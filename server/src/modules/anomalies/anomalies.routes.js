import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { onBatchPersisted } from '../ingest/ingest.service.js';
import { addOverviewContributor } from '../templates/overview.service.js';
import * as controller from './anomalies.controller.js';
import { listAnomaliesQuery, updateAnomalyBody } from './anomalies.schemas.js';
import { anomalyOverview, recordNewTemplates } from './anomalies.service.js';

/** Mounted at /api/projects/:id behind requireAuth + requireProject (see app.js). */
export const anomaliesRouter = Router();

anomaliesRouter.get('/anomalies', validate({ query: listAnomaliesQuery }), controller.list);
anomaliesRouter.patch('/anomalies/:aid', validate({ body: updateAnomalyBody }), controller.update);

/**
 * Plug anomaly detection into ingest (new patterns) and the overview (open count).
 * Called from createApp(); registering twice is a no-op (the registries are Sets).
 */
export function registerAnomalyHooks() {
  onBatchPersisted(recordNewTemplates);
  addOverviewContributor(anomalyOverview);
}
