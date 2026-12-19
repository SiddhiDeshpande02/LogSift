import express, { Router } from 'express';
import { MAX_INGEST_BODY } from '../../lib/limits.js';
import { requireApiKey } from '../../middleware/requireApiKey.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './ingest.controller.js';
import { ingestBody } from './ingest.schemas.js';

export const ingestRouter = Router();

// The API key is checked before the (up to 5 MB) body is read, so anonymous callers
// cannot make the server parse large payloads.
ingestRouter.post(
  '/ingest',
  requireApiKey,
  express.json({ limit: MAX_INGEST_BODY }),
  express.text({ limit: MAX_INGEST_BODY, type: 'text/plain' }),
  controller.normaliseBody,
  validate({ body: ingestBody }),
  controller.ingest,
);
