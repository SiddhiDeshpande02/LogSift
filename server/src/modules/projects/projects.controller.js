import { asyncHandler } from '../../lib/asyncHandler.js';
import * as projectsService from './projects.service.js';

/** GET /api/projects → 200 { projects } */
export const list = asyncHandler(async (req, res) => {
  res.json({ projects: await projectsService.listProjects(req.user.id) });
});

/** POST /api/projects → 201 { project, apiKey } (the only time the key is returned) */
export const create = asyncHandler(async (req, res) => {
  res.status(201).json(await projectsService.createProject(req.user.id, req.body));
});

/** GET /api/projects/:id → 200 { project } */
export const get = asyncHandler(async (req, res) => {
  res.json({ project: await projectsService.getProject(req.user.id, req.params.id) });
});

/** PATCH /api/projects/:id → 200 { project } */
export const update = asyncHandler(async (req, res) => {
  const project = await projectsService.updateProject(req.user.id, req.params.id, req.body);
  res.json({ project });
});

/** DELETE /api/projects/:id → 204 */
export const remove = asyncHandler(async (req, res) => {
  await projectsService.deleteProject(req.user.id, req.params.id);
  res.status(204).end();
});

/** POST /api/projects/:id/rotate-key → 200 { project, apiKey } */
export const rotateKey = asyncHandler(async (req, res) => {
  res.json(await projectsService.rotateApiKey(req.user.id, req.params.id));
});
