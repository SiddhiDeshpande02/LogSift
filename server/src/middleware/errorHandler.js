import { AppError } from '../lib/AppError.js';

/**
 * 404 for any route that did not match.
 * @type {import('express').RequestHandler}
 */
export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.path}`));
}

/**
 * Map known non-AppError failures (body parser, duplicate keys) to AppErrors.
 * Anything unknown becomes null and is treated as a 500.
 * @param {any} err
 * @returns {AppError | null}
 */
function normalise(err) {
  if (err instanceof AppError) return err;
  if (err?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (err?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  if (err?.code === 11000) {
    return AppError.conflict('DUPLICATE', 'A resource with these values already exists');
  }
  return null;
}

/**
 * Central error handler: the only place that writes error responses.
 * Unknown errors are logged with their stack and returned as a generic 500, so internal
 * details never leak to clients.
 * Express recognises error handlers by their 4-argument signature, hence the unused _next.
 * @type {import('express').ErrorRequestHandler}
 */
export function errorHandler(err, req, res, _next) {
  const appError = normalise(err);
  if (!appError) {
    req.log?.error({ err }, 'unhandled error');
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error', details: null },
    });
    return;
  }
  if (appError.status >= 500) req.log?.error({ err }, appError.message);
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, details: appError.details ?? null },
  });
}
