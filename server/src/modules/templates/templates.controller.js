import { asyncHandler } from '../../lib/asyncHandler.js';
import { listTemplateEvents } from '../events/events.service.js';
import { getOverview } from './overview.service.js';
import * as templatesService from './templates.service.js';

/** GET /api/projects/:id/templates → 200 { items, page, limit, total } */
export const list = asyncHandler(async (req, res) => {
  res.json(await templatesService.listTemplates(req.project._id, req.query));
});

/** GET /api/projects/:id/templates/:tid → 200 { template } */
export const get = asyncHandler(async (req, res) => {
  const template = await templatesService.findTemplate(req.project._id, req.params.tid);
  res.json({ template: templatesService.toPublicTemplate(template) });
});

/** GET /api/projects/:id/templates/:tid/timeline?range= → 200 { range, stepMs, points } */
export const timeline = asyncHandler(async (req, res) => {
  const template = await templatesService.findTemplate(req.project._id, req.params.tid);
  res.json(
    await templatesService.getTimeline(req.project._id, template.clusterId, req.query.range),
  );
});

/** GET /api/projects/:id/templates/:tid/events → 200 { items, nextCursor } */
export const events = asyncHandler(async (req, res) => {
  const template = await templatesService.findTemplate(req.project._id, req.params.tid);
  res.json(await listTemplateEvents(req.project._id, template, req.query));
});

/** GET /api/projects/:id/stats/overview?range= → 200 { totals, volume, topTemplates, ... } */
export const overview = asyncHandler(async (req, res) => {
  res.json(await getOverview(req.project, req.query.range));
});
