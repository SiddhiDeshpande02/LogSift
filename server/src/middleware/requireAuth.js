import { AppError } from '../lib/AppError.js';
import { verifyToken } from '../modules/auth/auth.service.js';

/**
 * Require `Authorization: Bearer <jwt>` and set `req.user = { id }`.
 * @type {import('express').RequestHandler}
 */
export function requireAuth(req, _res, next) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    next(AppError.unauthorized('UNAUTHORIZED', 'Missing bearer token'));
    return;
  }
  try {
    req.user = { id: verifyToken(token) };
    next();
  } catch (err) {
    next(err);
  }
}
