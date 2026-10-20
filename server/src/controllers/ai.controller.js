import { AgentError, runAgentTurn } from '../ai/agent.js';
import { describeGeminiError, isAiConfigured } from '../ai/gemini.js';
import { AiConversation } from '../models/aiConversation.model.js';
import { Note } from '../models/note.model.js';
import { refundAiRequest, reserveAiRequest } from '../services/usage.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

// Notes the AI is working on right now: one AI turn per note at a time.
const activeNotes = new Set();

// Notes whose last turn is still being closed with Gemini in the background
// (see finishInBackground in ai/agent.js): note id -> promise.
const settling = new Map();

function describeAiError(err) {
  return err instanceof AgentError ? err.message : describeGeminiError(err);
}

// The AI chat routes act on one of the user's own notes.
async function assertOwnNote(req) {
  if (!(await Note.exists({ _id: req.validated.params.id, owner: req.user._id }))) throw ApiError.notFound('Note not found');
}

// GET /api/notes/:id/ai
export async function getConversation(req, res) {
  await assertOwnNote(req);
  const conversation = await AiConversation.findOne({ note: req.validated.params.id }).sort({ updatedAt: -1 });
  res.json({
    success: true,
    data: {
      configured: isAiConfigured(),
      transcript: conversation?.transcript ?? [],
    },
  });
}

// DELETE /api/notes/:id/ai  ("New chat")
export async function clearConversation(req, res) {
  await assertOwnNote(req);
  const { id } = req.validated.params;
  if (activeNotes.has(id)) throw new ApiError(409, 'Wait for the AI to finish, or stop it, before starting a new chat.');
  await settling.get(id);
  await AiConversation.deleteMany({ note: id });
  res.status(204).end();
}

/**
 * POST /api/notes/:id/ai/messages
 * Runs the AI for one message and streams its progress back as Server-Sent Events.
 */
export async function sendMessage(req, res) {
  if (!isAiConfigured()) {
    throw new ApiError(503, 'The AI is off. Add GEMINI_API_KEY to server/.env.');
  }

  const { id } = req.validated.params;
  const { prompt, noteHtml, selection } = req.validated.body;

  await assertOwnNote(req);
  if (activeNotes.has(id)) throw new ApiError(409, 'The AI is already working on this note.');

  // One AI message uses one request from the user's allowance (429 with code AI_LIMIT if used up).
  await reserveAiRequest(req.user._id);

  activeNotes.add(id);
  let conversation;
  try {
    await settling.get(id); // the previous turn must be closed before continuing the conversation
    conversation =
      (await AiConversation.findOne({ note: id }).sort({ updatedAt: -1 })) ?? new AiConversation({ note: id });
  } catch (err) {
    activeNotes.delete(id);
    throw err;
  }

  // From here on the response is an event stream, so errors are sent as events, not JSON.
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // stop proxies (nginx) from buffering the stream
  });
  res.flushHeaders();

  const send = (event, data) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // The browser closing the connection (Stop button, closed tab) stops the AI too.
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  const state = { lastInteractionId: conversation.lastInteractionId };
  const transcript = [...conversation.transcript];

  try {
    await runAgentTurn({
      state,
      transcript,
      prompt,
      noteHtml,
      selection,
      userId: req.user._id,
      emit: send,
      signal: controller.signal,
    });
    send('done', {});
  } catch (err) {
    if (controller.signal.aborted) {
      transcript.push({ type: 'error', message: 'Stopped.' });
    } else {
      const message = describeAiError(err);
      if (!(err instanceof AgentError)) {
        logger.error(err);
        await refundAiRequest(req.user._id); // the AI failed on our side: don't charge for it
      }
      transcript.push({ type: 'error', message });
      send('error', { message });
    }
  } finally {
    activeNotes.delete(id);
    try {
      conversation.lastInteractionId = state.lastInteractionId;
      conversation.transcript = transcript;
      await conversation.save();
    } catch (saveErr) {
      logger.error(saveErr);
    }
    res.end();

    // Remember where to continue once Gemini has closed this turn in the background.
    if (state.settle) {
      const done = state.settle
        .then((lastInteractionId) => AiConversation.updateOne({ _id: conversation._id }, { lastInteractionId }))
        .catch((err) => logger.error(err))
        .finally(() => settling.delete(id));
      settling.set(id, done);
    }
  }
}
