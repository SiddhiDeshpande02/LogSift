import { asyncHandler } from '../../lib/asyncHandler.js';
import * as anomaliesService from './anomalies.service.js';

/** GET /api/projects/:id/anomalies → 200 { items, open } */
export const list = asyncHandler(async (req, res) => {
  res.json(await anomaliesService.listAnomalies(req.project._id, req.query));
});

/** PATCH /api/projects/:id/anomalies/:aid { status } → 200 { anomaly } */
export const update = asyncHandler(async (req, res) => {
  const anomaly = await anomaliesService.updateAnomalyStatus(
    req.project._id,
    req.params.aid,
    req.body.status,
  );
  res.json({ anomaly });
});
