import { describeGeminiError, isAiConfigured } from '../ai/gemini.js';
import { imageToNoteHtml, speechToText } from '../ai/media.js';
import { refundAiRequest, reserveAiRequest } from '../services/usage.js';
import { ApiError } from '../utils/ApiError.js';
import { detectAudioType, detectImageType } from '../utils/fileType.js';
import { logger } from '../utils/logger.js';

function requireAi() {
  if (!isAiConfigured()) throw new ApiError(503, 'The AI is off. Add GEMINI_API_KEY to server/.env.');
}

// Stops the Gemini request if the browser goes away (cancelled upload, closed tab).
function abortOnClose(res) {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller.signal;
}

// Uses one AI request from the user's allowance (given back if the AI fails) and turns
// Gemini errors into clear API errors; everything else goes to the central error handler.
async function callGemini(req, task) {
  await reserveAiRequest(req.user._id);
  try {
    return await task();
  } catch (err) {
    await refundAiRequest(req.user._id);
    if (typeof err.status === 'number' || err.name === 'TimeoutError') {
      logger.warn(`Gemini request failed: ${err.status ?? err.name} ${err.message}`);
      throw new ApiError(err.status === 429 ? 429 : 502, describeGeminiError(err));
    }
    throw err;
  }
}

// POST /api/ai/ocr  (multipart, field "image") -> { html }
export async function scanHandwriting(req, res) {
  requireAi();
  const type = detectImageType(req.file.buffer);
  if (!type) throw ApiError.badRequest('Upload a photo (PNG, JPEG, WebP, GIF or HEIC).');

  const signal = abortOnClose(res);
  const html = await callGemini(req, () => imageToNoteHtml(req.file.buffer, type, { signal }));
  if (!html) throw new ApiError(422, "Couldn't find any text in that image.");

  res.json({ success: true, data: { html } });
}

// POST /api/ai/transcribe  (multipart, field "audio") -> { text }
export async function transcribeSpeech(req, res) {
  requireAi();
  const type = detectAudioType(req.file.buffer);
  if (!type) throw ApiError.badRequest('Unsupported audio format. Record again or use WAV, WebM, Ogg, MP3 or M4A.');

  const signal = abortOnClose(res);
  const text = await callGemini(req, () => speechToText(req.file.buffer, type, { signal }));
  res.json({ success: true, data: { text } });
}
