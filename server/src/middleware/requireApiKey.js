import { AppError } from '../lib/AppError.js';
import { asyncHandler } from '../lib/asyncHandler.js';
import { findProjectByApiKey } from '../modules/projects/projects.service.js';

/**
 * Require `X-API-Key` and set `req.project` to the project that owns it.
 * Malformed, unknown and rotated-away keys all get the same 401.
 */
export const requireApiKey = asyncHandler(async (req, _res, next) => {
  const key = req.get('x-api-key');
  if (!key) throw AppError.unauthorized('MISSING_API_KEY', 'X-API-Key header is required');
  const project = await findProjectByApiKey(key);
  if (!project) throw AppError.unauthorized('INVALID_API_KEY', 'Invalid API key');
  req.project = project;
  next();
});
