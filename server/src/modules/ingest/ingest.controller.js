import { AppError } from '../../lib/AppError.js';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { MAX_INGEST_LINES } from '../../lib/limits.js';
import * as ingestService from './ingest.service.js';

/**
 * Accept text/plain as well as JSON: a text body becomes `{ lines }` (one per line), with
 * the optional batchId and source taken from the X-Batch-Id / X-Source headers.
 * Then enforce the line limit with 413, like the byte limit.
 * @type {import('express').RequestHandler}
 */
export function normaliseBody(req, _res, next) {
  if (typeof req.body === 'string') {
    req.body = {
      lines: req.body.split(/\r?\n/).filter((line) => line.trim() !== ''),
      ...(req.get('x-batch-id') && { batchId: req.get('x-batch-id') }),
      ...(req.get('x-source') && { source: req.get('x-source') }),
    };
  }
  if (Array.isArray(req.body?.lines) && req.body.lines.length > MAX_INGEST_LINES) {
    next(
      new AppError(413, 'TOO_MANY_LINES', `At most ${MAX_INGEST_LINES} lines per request`, {
        received: req.body.lines.length,
      }),
    );
    return;
  }
  next();
}

/** POST /api/v1/ingest → 200 { accepted, skipped, templates, newTemplates, ... } */
export const ingest = asyncHandler(async (req, res) => {
  res.json(await ingestService.ingestBatch(req.project, req.body));
});
