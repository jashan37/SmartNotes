import { GoogleGenAI } from '@google/genai';
import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../config/env.js';
import { NoteDocument } from './noteDocument.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { EDIT_TOOL_NAMES, TOOLS, runTool } from './tools.js';

const MAX_STEPS = 20; // model calls per user message, so a confused turn can't loop forever
const REQUEST_TIMEOUT_MS = 180_000;
const RETRY_DELAYS_S = [10, 20, 40];

// Gemini sends a tool's arguments in one piece, so edits are replayed into the note
// over a short time: the user sees the AI "write" instead of the note jumping.
const REVEAL_FRAME_MS = 45;
const REVEAL_MS_PER_CHAR = 2.5;
const REVEAL_MIN_MS = 400;
const REVEAL_MAX_MS = 3500;

let client = null;

export function isAiConfigured() {
  return Boolean(env.GEMINI_API_KEY);
}

function getClient() {
  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

// Thrown for problems the user should see in the chat panel.
export class AgentError extends Error {}

// The current note and the date travel with every user message, because the user may have
// edited the note since the last turn.
function userMessage(prompt, noteHtml) {
  const today = new Date().toISOString().slice(0, 10);
  return `Today's date: ${today}\n\n<current_note>\n${noteHtml || '<p></p>'}\n</current_note>\n\n${prompt}`;
}

function parseArguments(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null; // reported to the model as invalid arguments
  }
}

// The free Gemini tier allows only a few requests per minute, and one AI message can need
// several. When Google says "too many requests", wait and try again instead of failing.
// (Errors only happen here before any output was streamed, so a retry never repeats text.)
async function createWithRetry(params, { emit, signal }) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await getClient().interactions.create(params, { signal, timeout_ms: REQUEST_TIMEOUT_MS });
    } catch (err) {
      const retryable = err.status === 429 || err.status === 500 || err.status === 503;
      if (!retryable || attempt >= RETRY_DELAYS_S.length || signal.aborted) throw err;
      const seconds = RETRY_DELAYS_S[attempt];
      emit('status', { text: `The AI is busy. Trying again in ${seconds} seconds…` });
      await sleep(seconds * 1000, undefined, { signal });
    }
  }
}

/**
 * One model call. Streams text and status to the browser and resolves with
 * { id, status, text, calls: [{ id, name, args }] }.
 */
async function streamStep({ input, previousId, emit, signal }) {
  const stream = await createWithRetry(
    {
      model: env.AI_MODEL,
      system_instruction: SYSTEM_PROMPT,
      input,
      tools: TOOLS,
      generation_config: { thinking_level: env.AI_THINKING, thinking_summaries: 'auto' },
      ...(previousId && { previous_interaction_id: previousId }),
      stream: true,
    },
    { emit, signal },
  );

  let id = null;
  let status = null;
  let text = '';
  const calls = new Map(); // step index -> { id, name, raw }

  for await (const event of stream) {
    switch (event.event_type) {
      case 'interaction.created':
        id = event.interaction?.id ?? id;
        break;

      case 'step.start':
        if (event.step?.type === 'function_call') {
          const { id: callId, name, arguments: args } = event.step;
          calls.set(event.index, { id: callId, name, raw: args && Object.keys(args).length ? args : '' });
          if (EDIT_TOOL_NAMES.has(name)) emit('edit_start', { id: callId, tool: name });
        }
        break;

      case 'step.delta': {
        const { delta } = event;
        if (delta.type === 'text' && delta.text) {
          text += delta.text;
          emit('text', { text: delta.text });
        } else if (delta.type === 'arguments_delta') {
          const call = calls.get(event.index);
          if (call && typeof call.raw === 'string') call.raw += delta.arguments ?? '';
        } else if (delta.type === 'thought_summary' && delta.content?.type === 'text' && delta.content.text) {
          emit('status', { text: delta.content.text });
        }
        break;
      }

      case 'interaction.completed':
        id = event.interaction?.id ?? id;
        status = event.interaction?.status ?? status;
        break;

      case 'error':
        throw new AgentError(event.error?.message ?? 'The AI service reported an error.');

      default:
        break;
    }
  }

  return {
    id,
    status,
    text,
    calls: [...calls.values()].map((call) => ({ id: call.id, name: call.name, args: parseArguments(call.raw) })),
  };
}

// Replays an edit into the note a few characters at a time.
async function revealEdit(doc, call, emit, signal) {
  const field = call.name === 'edit_note' ? 'new_html' : 'html';
  const full = call.args?.[field];
  if (typeof full !== 'string' || full.length === 0) return;

  const duration = Math.min(REVEAL_MAX_MS, Math.max(REVEAL_MIN_MS, full.length * REVEAL_MS_PER_CHAR));
  const frames = Math.max(1, Math.round(duration / REVEAL_FRAME_MS));

  for (let frame = 1; frame < frames; frame += 1) {
    if (signal.aborted) return;
    const partial = full.slice(0, Math.floor((full.length * frame) / frames));
    const html = doc.preview(call.name, { ...call.args, [field]: partial });
    if (html === null) return; // e.g. old_html doesn't match: the tool will report the error
    emit('note', { html });
    await sleep(REVEAL_FRAME_MS, undefined, { signal });
  }
}

/**
 * Runs the agent for one user message: model call -> run the tools it asks for -> repeat,
 * until it answers without calling a tool.
 *
 * Gemini keeps the conversation on its side; we only remember the last finished
 * interaction's id (`state.lastInteractionId`) and continue from it next time.
 */
export async function runAgentTurn({ state, transcript, prompt, noteHtml, emit, signal }) {
  const doc = new NoteDocument(noteHtml);
  transcript.push({ type: 'user', text: prompt });

  let input = userMessage(prompt, noteHtml);
  let previousId = state.lastInteractionId ?? null;

  for (let step = 1; step <= MAX_STEPS; step += 1) {
    let result;
    try {
      result = await streamStep({ input, previousId, emit, signal });
    } catch (err) {
      // Stored conversations expire after a while. If the old one is gone, start a fresh one.
      if (step === 1 && previousId && (err.status === 404 || err.status === 400) && !signal.aborted) {
        previousId = null;
        step -= 1;
        continue;
      }
      throw err;
    }

    if (result.text.trim()) {
      const last = transcript.at(-1);
      if (last?.type === 'text') last.text += result.text;
      else transcript.push({ type: 'text', text: result.text });
    }

    if (result.status === 'completed' && result.calls.length === 0) {
      state.lastInteractionId = result.id;
      return { html: doc.html };
    }
    if (result.calls.length === 0) {
      throw new AgentError(`The AI stopped unexpectedly (${result.status ?? 'no status'}). Try again.`);
    }

    // Run every requested tool, then send all the results back in one go.
    const outputs = [];
    for (const call of result.calls) {
      if (!call.args) {
        outputs.push({ call, output: 'Invalid arguments: they were not valid JSON.', isError: true });
        continue;
      }
      if (EDIT_TOOL_NAMES.has(call.name)) await revealEdit(doc, call, emit, signal);
      const { output, isError } = await runTool(call, { doc, transcript, emit, signal });
      outputs.push({ call, output, isError });
    }

    input = outputs.map(({ call, output, isError }) => ({
      type: 'function_result',
      name: call.name,
      call_id: call.id,
      result: output,
      ...(isError && { is_error: true }),
    }));
    previousId = result.id;
  }

  throw new AgentError('The AI stopped after too many steps. Try breaking the request into smaller parts.');
}
