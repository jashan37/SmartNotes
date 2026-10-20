import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

// Autosave sends a request every few hundred ms while typing, so the limit is per minute and generous.
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) => next(ApiError.tooManyRequests()),
});

// AI requests run model calls (and can cost money), so they get a much tighter limit.
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) =>
    next(ApiError.tooManyRequests('Too many AI requests. Wait a minute and try again.')),
});

// Sign-in and sign-up: slows down password guessing.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) => next(ApiError.tooManyRequests('Too many sign-in attempts. Try again in a few minutes.')),
});
