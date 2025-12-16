import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

import { AppError } from './errors';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      issues: err.issues,
    });
  }

  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json({ error: 'APP_ERROR', message: err.message, details: err.details });
  }

  // eslint-disable-next-line no-console
  console.error(err);

  return res
    .status(500)
    .json({ error: 'INTERNAL_SERVER_ERROR', message: 'Unexpected error' });
};
