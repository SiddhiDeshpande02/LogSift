import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { validate } from '../../middleware/validate.js';
import { previewBody } from './mine.schemas.js';
import { previewTemplates } from './mine.service.js';

export const mineRouter = Router();

/**
 * POST /api/mine/preview → 200 { stats, templates, assignments }
 * Synchronous and CPU-only, so there is no controller file: the handler is one line.
 */
mineRouter.post('/preview', requireAuth, validate({ body: previewBody }), (req, res) => {
  res.json(previewTemplates(req.body.lines, req.body.settings));
});
