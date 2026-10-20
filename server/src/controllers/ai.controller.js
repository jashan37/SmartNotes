import { AgentError, runAgentTurn } from '../ai/agent.js';
import { describeGeminiError, isAiConfigured } from '../ai/gemini.js';
import { AiConversation } from '../models/aiConversation.model.js';
import { Note } from '../models/note.model.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

// Notes the AI is working on right now: one AI turn per note at a time.
const activeNotes = new Set();

function describeAiError(err) {
  return err instanceof AgentError ? err.message : describeGeminiError(err);
}

// GET /api/notes/:id/ai
export async function getConversation(req, res) {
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
  const { id } = req.validated.params;
  if (activeNotes.has(id)) throw new ApiError(409, 'Wait for the AI to finish, or stop it, before starting a new chat.');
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
  const { prompt, noteHtml } = req.validated.body;

  const noteExists = await Note.exists({ _id: id });
  if (!noteExists) throw ApiError.notFound('Note not found');
  if (activeNotes.has(id)) throw new ApiError(409, 'The AI is already working on this note.');

  const conversation =
    (await AiConversation.findOne({ note: id }).sort({ updatedAt: -1 })) ?? new AiConversation({ note: id });

  activeNotes.add(id);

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
    await runAgentTurn({ state, transcript, prompt, noteHtml, emit: send, signal: controller.signal });
    send('done', {});
  } catch (err) {
    if (controller.signal.aborted) {
      transcript.push({ type: 'error', message: 'Stopped.' });
    } else {
      const message = describeAiError(err);
      if (!(err instanceof AgentError)) logger.error(err);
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
  }
}
