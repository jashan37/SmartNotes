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

// Each AI message can run many model calls (and costs money), so it gets a much tighter limit.
export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (req, res, next) =>
    next(ApiError.tooManyRequests('Too many AI requests. Wait a minute and try again.')),
});
