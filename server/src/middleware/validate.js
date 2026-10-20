import { ApiError } from '../utils/ApiError.js';

/**
 * Validates parts of the request against zod schemas, e.g. validate({ params, body }).
 * Parsed (cleaned, defaulted) values are stored on req.validated so handlers never touch raw input.
 * (Express 5 makes req.query read-only, so we don't overwrite the originals.)
 */
export const validate = (schemas) => (req, res, next) => {
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: [part, ...issue.path].join('.'),
        message: issue.message,
      }));
      return next(ApiError.badRequest('Validation failed', details));
    }

    req.validated = { ...req.validated, [part]: result.data };
  }

  next();
};
