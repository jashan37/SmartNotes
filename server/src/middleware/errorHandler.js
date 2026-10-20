import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

const GENERIC_MESSAGE = 'Something went wrong on our side. Please try again.';

// Turns any thrown error into a status code and a message that is safe to send to the client.
function classify(err) {
  if (err instanceof ApiError) {
    return { status: err.statusCode, message: err.message, details: err.details };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 400, message: `Invalid value for ${err.path}` };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return { status: 400, message: 'Validation failed', details };
  }
  // Errors raised by express.json()
  if (err.type === 'entity.parse.failed') {
    return { status: 400, message: 'Request body is not valid JSON' };
  }
  if (err.type === 'entity.too.large') {
    return { status: 413, message: 'Request body is too large' };
  }
  return { status: 500, message: GENERIC_MESSAGE };
}

// Central error handler: every error in the app ends up here (Express 5 forwards async errors too).
// Express recognises error handlers by their four arguments, so `next` must stay in the signature.
export function errorHandler(err, req, res, next) {
  const { status, message, details } = classify(err);

  if (status >= 500) {
    logger.error(err);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${status} ${message}`);
  }

  if (res.headersSent) return next(err);

  res.status(status).json({
    success: false,
    error: {
      message,
      ...(details && { details }),
      // Stack traces help while developing but must never leak in production.
      ...(status >= 500 && !env.isProduction && { stack: err.stack }),
    },
  });
}
