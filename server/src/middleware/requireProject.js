import { asyncHandler } from '../lib/asyncHandler.js';
import { findOwnedProject } from '../modules/projects/projects.service.js';

/**
 * Ownership check for every `/api/projects/:id/...` data route. Runs after requireAuth and
 * sets `req.project`. Another user's project (or a malformed id) is a 404, so services below
 * can trust `req.project._id` and always filter by it.
 */
export const requireProject = asyncHandler(async (req, _res, next) => {
  req.project = await findOwnedProject(req.user.id, req.params.id);
  next();
});
