import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../config/env.js';
import { createInteraction } from './gemini.js';
import { NoteDocument } from './noteDocument.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { EDIT_HTML_FIELD, EDIT_TOOL_NAMES, checkEdit, getTools, runTool } from './tools.js';

const MAX_STEPS = 20; // model calls per user message, so a confused turn can't loop forever

// Gemini sends a tool's arguments in one piece, so edits are replayed into the note
// over a short time: the user sees the AI "write" instead of the note jumping.
const REVEAL_FRAME_MS = 45;
const REVEAL_MS_PER_CHAR = 2.5;
const REVEAL_MIN_MS = 400;
const REVEAL_MAX_MS = 3500;

// Thrown for problems the user should see in the chat panel.
export class AgentError extends Error {}

// The current note (as blocks with ids) and the date travel with every user message,
// because the user may have edited the note since the last turn.
function userMessage(prompt, doc, selection) {
  const today = new Date().toISOString().slice(0, 10);
  const parts = [
    `Today's date: ${today}`,
    `<current_note>\n${doc.outline()}\n</current_note>\n(Block ids are for this message only.)`,
  ];

  // What the user had selected in the note, so "this" and "it" have a meaning.
  const blocks = doc.blocks.slice(selection?.fromBlock ?? 0, (selection?.toBlock ?? -1) + 1).map((block) => block.id);
  if (selection?.text && blocks.length) {
    const where = blocks.length === 1 ? `block ${blocks[0]}` : `blocks ${blocks[0]} to ${blocks.at(-1)}`;
    parts.push(
      `<selection in="${where}">\n${selection.text}\n</selection>\n` +
        '(The user selected this text before writing. Words like "this", "it" or "the selection" refer to it; change only that part unless asked otherwise.)',
    );
  }

  parts.push(prompt);
  return parts.join('\n\n');
}

function parseArguments(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null; // reported to the model as invalid arguments
  }
}

// The settings every model call shares.
function requestParams(input, previousId) {
  return {
    model: env.AI_MODEL,
    system_instruction: SYSTEM_PROMPT,
    input,
    tools: getTools(),
    generation_config: { thinking_level: env.AI_THINKING, thinking_summaries: 'auto' },
    ...(previousId && { previous_interaction_id: previousId }),
  };
}

/**
 * One model call. Streams text and status to the browser and resolves with
 * { id, status, text, calls: [{ id, name, args }] }.
 */
async function streamStep({ input, previousId, emit, signal }) {
  // Rate-limit retries happen before any output is streamed, so a retry never repeats text.
  const stream = await createInteraction(
    { ...requestParams(input, previousId), stream: true },
    {
      signal,
      onRetry: (seconds) => emit('status', { text: `The AI is busy. Trying again in ${seconds} seconds…` }),
    },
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

/**
 * When the AI's edits finish the request and it already wrote its reply, the user has
 * everything. Gemini still needs the tool results to close its side of the conversation;
 * that call runs in the background, so the user doesn't wait for it (each call can take
 * 15–30 seconds on the free tier). Resolves to the interaction id to continue from next
 * time, or null to start a fresh conversation.
 */
function finishInBackground(input, previousId) {
  return createInteraction(requestParams(input, previousId))
    .then((interaction) => (interaction.status === 'completed' ? interaction.id : null))
    .catch(() => null);
}

// Replays an edit into the note a few characters at a time.
async function revealEdit(doc, call, emit, signal) {
  const field = EDIT_HTML_FIELD[call.name];
  const full = field && call.args?.[field];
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
export async function runAgentTurn({ state, transcript, prompt, noteHtml, selection, userId, emit, signal }) {
  const doc = new NoteDocument(noteHtml);
  transcript.push({ type: 'user', text: prompt });

  let input = userMessage(prompt, doc, selection);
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
      if (EDIT_TOOL_NAMES.has(call.name)) {
        const refusal = checkEdit(call, doc);
        if (refusal) {
          outputs.push({ call, output: refusal, isError: true });
          continue;
        }
        await revealEdit(doc, call, emit, signal);
      }
      const { output, isError } = await runTool(call, { doc, transcript, userId, emit, signal });
      outputs.push({ call, output, isError });
    }

    input = outputs.map(({ call, output, isError }) => ({
      type: 'function_result',
      name: call.name,
      call_id: call.id,
      result: output,
      ...(isError && { is_error: true }),
    }));

    // Edits that all worked and came with a reply (in the text or a tool's `reply`): the request is done.
    const replies = result.calls.map((call) => call.args?.reply?.trim()).filter(Boolean);
    const finished =
      (replies.length > 0 || result.text.trim()) &&
      result.calls.every((call) => EDIT_TOOL_NAMES.has(call.name)) &&
      outputs.every((o) => !o.isError);
    if (finished) {
      if (!result.text.trim()) {
        const text = replies.join(' ');
        emit('text', { text });
        transcript.push({ type: 'text', text });
      }
      state.lastInteractionId = null;
      state.settle = finishInBackground(input, result.id);
      return { html: doc.html };
    }
    previousId = result.id;
  }

  throw new AgentError('The AI stopped after too many steps. Try breaking the request into smaller parts.');
}
