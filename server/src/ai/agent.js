import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { NoteDocument } from './noteDocument.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { EDIT_TOOL_NAMES, NOTE_TOOLS, WEB_TOOLS, runNoteTool } from './tools.js';

const MAX_STEPS = 25; // model calls per user message, so a confused turn can't loop forever
const MAX_JSON_RETRIES = 2;
const PREVIEW_INTERVAL_MS = 60;

const BETAS = [
  'thinking-display-updates-2026-08-18', // short progress notes while the AI works
  'server-side-fallback-2026-07-01', // retry on another model if a request is declined
  'thinking-binding-controls-2026-08-01', // never fail a chat over a saved-thinking mismatch
];

let client = null;

export function isAiConfigured() {
  return Boolean(env.ANTHROPIC_API_KEY);
}

function getClient() {
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return client;
}

// Thrown for problems the user should see in the chat panel.
export class AgentError extends Error {}

// The current note and the date travel in the user message (not the system prompt),
// so the conversation's earlier messages never change.
function userTurn(prompt, noteHtml) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    role: 'user',
    content: [
      {
        type: 'text',
        text: `Today's date: ${today}\n\n<current_note>\n${noteHtml || '<p></p>'}\n</current_note>\n\n${prompt}`,
      },
    ],
  };
}

// API responses are stored and sent back later, so keep a plain-JSON copy
// (the SDK's streamed blocks carry lazy getters).
const plain = (value) => JSON.parse(JSON.stringify(value));

function searchResults(block) {
  if (!Array.isArray(block.content)) return [];
  return block.content
    .filter((r) => r.type === 'web_search_result')
    .slice(0, 8)
    .map((r) => ({ title: r.title, url: r.url }));
}

function fetchedTitle(block) {
  const result = block.content;
  if (result?.type !== 'web_fetch_result') return null;
  return result.content?.title || result.url;
}

// Adds this step's text and research activity to the chat transcript, in order.
function recordActivity(transcript, content) {
  const research = new Map(); // server tool id -> transcript item
  for (const block of content) {
    if (block.type === 'text' && block.text.trim()) {
      const last = transcript.at(-1);
      if (last?.type === 'text') last.text += block.text;
      else transcript.push({ type: 'text', text: block.text });
    } else if (block.type === 'server_tool_use' && block.name === 'web_search') {
      const item = { type: 'search', query: block.input?.query ?? '', results: [] };
      research.set(block.id, item);
      transcript.push(item);
    } else if (block.type === 'server_tool_use' && block.name === 'web_fetch') {
      const item = { type: 'fetch', url: block.input?.url ?? '', title: null };
      research.set(block.id, item);
      transcript.push(item);
    } else if (block.type === 'web_search_tool_result' && research.has(block.tool_use_id)) {
      research.get(block.tool_use_id).results = searchResults(block);
    } else if (block.type === 'web_fetch_tool_result' && research.has(block.tool_use_id)) {
      research.get(block.tool_use_id).title = fetchedTitle(block);
    }
  }
}

/**
 * Streams one model call. Forwards text, progress notes, research activity and live
 * previews of note edits to the browser through `emit`, and resolves with the final message.
 */
async function streamStep({ messages, doc, emit, signal }) {
  const stream = getClient().beta.messages.stream(
    {
      model: env.AI_MODEL,
      max_tokens: 64000,
      betas: BETAS,
      fallbacks: 'default',
      thinking: {
        type: 'adaptive',
        display: 'updates',
        block_binding: { prefix_mismatch_behavior: 'drop_block' },
      },
      output_config: { effort: env.AI_EFFORT },
      cache_control: { type: 'ephemeral' }, // caches the conversation so far for the next step
      system: SYSTEM_PROMPT,
      tools: [...NOTE_TOOLS, ...WEB_TOOLS],
      messages,
    },
    { signal },
  );

  let lastPreview = 0;

  stream.on('streamEvent', (event, snapshot) => {
    if (event.type === 'content_block_start') {
      const block = event.content_block;
      if (block.type === 'tool_use' && EDIT_TOOL_NAMES.has(block.name)) {
        emit('edit_start', { id: block.id, tool: block.name });
      } else if (block.type === 'web_search_tool_result') {
        emit('search_results', { id: block.tool_use_id, results: searchResults(block) });
      } else if (block.type === 'web_fetch_tool_result') {
        emit('fetch_result', { id: block.tool_use_id, title: fetchedTitle(block) });
      }
      return;
    }

    if (event.type === 'content_block_delta') {
      const { delta } = event;
      if (delta.type === 'text_delta') {
        emit('text', { text: delta.text });
      } else if (delta.type === 'thinking_delta' && delta.thinking) {
        emit('status', { text: delta.thinking });
      } else if (delta.type === 'input_json_delta') {
        const block = snapshot.content[event.index];
        const now = Date.now();
        if (block?.type === 'tool_use' && now - lastPreview >= PREVIEW_INTERVAL_MS) {
          lastPreview = now;
          let input;
          try {
            input = block.input; // partial object parsed from the JSON streamed so far
          } catch {
            return;
          }
          const html = doc.preview(block.name, input);
          if (html !== null) emit('note', { html });
        }
      }
      return;
    }

    if (event.type === 'content_block_stop') {
      const block = snapshot.content[event.index];
      if (block?.type === 'server_tool_use' && block.name === 'web_search') {
        emit('search', { id: block.id, query: block.input?.query ?? '' });
      } else if (block?.type === 'server_tool_use' && block.name === 'web_fetch') {
        emit('fetch', { id: block.id, url: block.input?.url ?? '' });
      } else if (block?.type === 'thinking') {
        emit('status_end', {});
      }
    }
  });

  return stream.finalMessage();
}

/**
 * Runs the agent for one user message: model call -> run requested tools -> repeat,
 * until Claude answers without asking for a tool.
 *
 * `messages` (API history) and `transcript` (what the chat panel shows) are updated in place,
 * always leaving `messages` in a state the API accepts, even if the turn is stopped midway.
 */
export async function runAgentTurn({ messages, transcript, prompt, noteHtml, emit, signal }) {
  const doc = new NoteDocument(noteHtml);
  messages.push(userTurn(prompt, noteHtml));
  transcript.push({ type: 'user', text: prompt });

  let jsonRetries = 0;

  for (let step = 1; step <= MAX_STEPS; step += 1) {
    let message;
    try {
      message = await streamStep({ messages, doc, emit, signal });
      jsonRetries = 0;
    } catch (err) {
      // With streamed tool input, unparseable JSON rejects the stream: re-issue that step.
      // API errors and a user's Stop are passed on.
      if (err instanceof Anthropic.APIError || signal.aborted || jsonRetries >= MAX_JSON_RETRIES) throw err;
      jsonRetries += 1;
      logger.warn(`AI tool input was not valid JSON, retrying the step (${err.message})`);
      continue;
    }

    recordActivity(transcript, message.content);

    if (message.stop_reason === 'refusal') {
      throw new AgentError("The AI couldn't help with this request. Try rephrasing it.");
    }

    // A long server-side step (web research) paused: send the turn back to let it continue.
    if (message.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: plain(message.content) });
      continue;
    }

    const toolCalls = message.content.filter((block) => block.type === 'tool_use');

    // Never run a tool whose input was cut off by the output limit.
    if (message.stop_reason === 'max_tokens' && toolCalls.length > 0) {
      throw new AgentError('The AI ran out of room while writing. Try asking for a shorter piece.');
    }

    messages.push({ role: 'assistant', content: plain(message.content) });
    if (toolCalls.length === 0) return { html: doc.html };

    // Results for every tool call go back together in one user message.
    const toolResults = toolCalls.map((block) => {
      const { toolResult, edit, error } = runNoteTool(doc, block);
      if (edit) {
        emit('edit', { id: block.id, ...edit, html: doc.html });
        transcript.push({ type: 'edit', ...edit });
      } else if (error) {
        emit('edit_error', { id: block.id, message: error });
      }
      return toolResult;
    });
    messages.push({ role: 'user', content: toolResults });
  }

  throw new AgentError('The AI stopped after too many steps. Try breaking the request into smaller parts.');
}
