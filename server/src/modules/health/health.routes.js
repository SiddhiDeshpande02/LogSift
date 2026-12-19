import { Router } from 'express';
import { isDbReady } from '../../config/db.js';
import { asyncHandler } from '../../lib/asyncHandler.js';

export const healthRouter = Router();

/**
 * GET /health: liveness. Answers 200 as long as the process can serve HTTP; it does not
 * touch the database, so a DB outage does not make an orchestrator restart the process.
 */
healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
});

/**
 * GET /ready: readiness. 200 only if MongoDB answers a ping, otherwise 503, so a load
 * balancer stops sending traffic until the database is back.
 */
healthRouter.get(
  '/ready',
  asyncHandler(async (_req, res) => {
    const up = await isDbReady();
    res.status(up ? 200 : 503).json({
      status: up ? 'ready' : 'not_ready',
      checks: { mongo: up ? 'up' : 'down' },
    });
  }),
);
