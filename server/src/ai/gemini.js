import { GoogleGenAI } from '@google/genai';
import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../config/env.js';

const REQUEST_TIMEOUT_MS = 180_000;
const RETRY_DELAYS_S = [10, 20, 40];

let client = null;

export function isAiConfigured() {
  return Boolean(env.GEMINI_API_KEY);
}

export function getGemini() {
  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

/**
 * interactions.create with retries. The free Gemini tier allows only a few requests per minute,
 * so "too many requests" (and temporary server errors) are retried after a pause instead of failing.
 * `onRetry(seconds)` lets the caller tell the user it is waiting.
 */
export async function createInteraction(params, { signal, onRetry } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await getGemini().interactions.create(params, { signal, timeout_ms: REQUEST_TIMEOUT_MS });
    } catch (err) {
      const retryable = err.status === 429 || err.status === 500 || err.status === 503;
      if (!retryable || attempt >= RETRY_DELAYS_S.length || signal?.aborted) throw err;
      const seconds = RETRY_DELAYS_S[attempt];
      onRetry?.(seconds);
      await sleep(seconds * 1000, undefined, signal ? { signal } : undefined);
    }
  }
}

// The text of a finished (non-streamed) interaction.
export function outputText(interaction) {
  return (interaction.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('')
    .trim();
}

// The first image in a finished interaction: { data (base64), mime_type } or null.
export function outputImage(interaction) {
  return (
    (interaction.steps ?? [])
      .flatMap((step) => step.content ?? [])
      .find((part) => part.type === 'image' && part.data) ?? null
  );
}

// Setup problems (the key, the model) are for whoever runs the server. Locally the message says
// what to fix; on the live site visitors get a plain message and the details go to the log.
const setupProblem = (hint) =>
  env.NODE_ENV === 'production' ? "The AI isn't available right now. Please try again later." : hint;

export const AI_OFF_MESSAGE = setupProblem('The AI is off. Add GEMINI_API_KEY to server/.env.');

// A short, user-facing explanation for errors from the Gemini API (by HTTP status).
export function describeGeminiError(err) {
  switch (err.status) {
    case 400:
      return `The AI request was rejected: ${err.message}`;
    case 401:
    case 403:
      return setupProblem('The AI key was rejected. Check GEMINI_API_KEY in server/.env.');
    case 404:
      return setupProblem(`The AI model "${env.AI_MODEL}" isn't available for this key. Set AI_MODEL in server/.env.`);
    case 429:
      return 'The AI usage limit for this key was reached. Wait a minute (or check your Gemini plan) and try again.';
    default:
      if (err.status >= 500) return 'The AI service had a problem. Try again shortly.';
      if (err.name === 'TimeoutError') return 'The AI took too long to answer. Try again.';
      return "Couldn't reach the AI service. Check your internet connection.";
  }
}
