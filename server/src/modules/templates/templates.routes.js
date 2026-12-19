import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import * as controller from './templates.controller.js';
import { eventsQuery, listTemplatesQuery, rangeQuery } from './templates.schemas.js';

/**
 * Mounted at /api/projects/:id behind requireAuth + requireProject (see app.js), so every
 * handler can rely on req.project being the caller's own project.
 */
export const templatesRouter = Router();

templatesRouter.get('/templates', validate({ query: listTemplatesQuery }), controller.list);
templatesRouter.get('/templates/:tid', controller.get);
templatesRouter.get(
  '/templates/:tid/timeline',
  validate({ query: rangeQuery }),
  controller.timeline,
);
templatesRouter.get('/templates/:tid/events', validate({ query: eventsQuery }), controller.events);
templatesRouter.get('/stats/overview', validate({ query: rangeQuery }), controller.overview);
