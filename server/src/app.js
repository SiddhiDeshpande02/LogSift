import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { getConfig } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { requireAuth } from './middleware/requireAuth.js';
import { requireProject } from './middleware/requireProject.js';
import { anomaliesRouter, registerAnomalyHooks } from './modules/anomalies/anomalies.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { ingestRouter } from './modules/ingest/ingest.routes.js';
import { mineRouter } from './modules/mine/mine.routes.js';
import { projectsRouter } from './modules/projects/projects.routes.js';
import { templatesRouter } from './modules/templates/templates.routes.js';

/**
 * Build the Express application without opening a port or a database connection.
 * Tests import this and drive it with Supertest; server.js adds the network and DB.
 * @returns {import('express').Express}
 */
export function createApp() {
  const config = getConfig();
  const app = express();
  registerAnomalyHooks();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      autoLogging: { ignore: (req) => req.url === '/health' },
      // Log only what helps debugging; headers stay out, so tokens and keys cannot leak.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  // Ingest parses its own (larger, 5 MB) bodies, so it is mounted before the 1 MB parser.
  app.use('/api/v1', ingestRouter);
  app.use(express.json({ limit: '1mb' }));

  app.use(healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/projects', projectsRouter);
  // Project data routes: auth + ownership check once, for everything below /:id.
  app.use('/api/projects/:id', requireAuth, requireProject, templatesRouter, anomaliesRouter);
  app.use('/api/mine', mineRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
