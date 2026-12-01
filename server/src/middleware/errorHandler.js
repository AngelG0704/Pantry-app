import { logger } from '../logger.js';
import { monitoring } from '../monitoring.js';

export function errorHandler(err, req, res, next) {
  const status = err.status ?? 500;

  if (status >= 500) {
    (req.log ?? logger).error({ err }, 'request failed');

    // Error tracking must never stop the client from getting its answer.
    try {
      monitoring.captureError(err, req);
    } catch (trackingError) {
      (req.log ?? logger).warn({ err: trackingError }, 'error tracking failed');
    }
  }

  if (res.headersSent) {
    return next(err);
  }

  res.status(status).json({
    error: status >= 500 ? 'Something went wrong' : err.message,
  });
}