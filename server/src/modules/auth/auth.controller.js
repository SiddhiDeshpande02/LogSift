import { asyncHandler } from '../../lib/asyncHandler.js';
import * as authService from './auth.service.js';

/** POST /api/auth/register → 201 { user, token } */
export const register = asyncHandler(async (req, res) => {
  res.status(201).json(await authService.register(req.body));
});

/** POST /api/auth/login → 200 { user, token } */
export const login = asyncHandler(async (req, res) => {
  res.json(await authService.login(req.body));
});

/** GET /api/auth/me → 200 { user } */
export const me = asyncHandler(async (req, res) => {
  res.json({ user: await authService.getCurrentUser(req.user.id) });
});
