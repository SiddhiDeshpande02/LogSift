import mongoose from 'mongoose';
import { detectSpike, inCooldown, SPIKE_DEFAULTS } from '../../core/spike.js';
import { AppError } from '../../lib/AppError.js';
import { Template } from '../templates/template.model.js';
import { TemplateBucket } from '../templates/templateBucket.model.js';
import { Anomaly, toPublicAnomaly } from './anomaly.model.js';

const MINUTE = 60_000;
export const WARMUP_LINES = 500;
export const WARMUP_MS = 10 * MINUTE;
export const SPIKE_COOLDOWN_MS = 15 * MINUTE;
/** Closed minutes re-checked on each run, so a missed or late run still catches a burst. */
const LOOKBACK_MINUTES = 5;

const floorMinute = (t) => Math.floor(new Date(t).getTime() / MINUTE) * MINUTE;

/** Insert anomalies, silently skipping ones whose dedupeKey already exists. */
async function insertAnomalies(docs) {
  if (!docs.length) return 0;
  try {
    return (await Anomaly.insertMany(docs, { ordered: false })).length;
  } catch (err) {
    if ((err.writeErrors ?? []).every((w) => (w.code ?? w.err?.code) === 11000)) {
      return err.insertedDocs?.length ?? 0;
    }
    throw err;
  }
}

/** Severity of a new pattern follows its most severe level. */
function levelSeverity(levels) {
  if (levels.fatal || levels.error) return 'high';
  return levels.warn ? 'medium' : 'low';
}

/**
 * Ingest hook: one `new_template` anomaly per pattern first seen in this batch, unless the
 * project is still warming up (fewer than 500 lines before this batch, or the pattern
 * appeared within 10 minutes of the project's first event). Without warm-up, the first
 * batch of every project would flag every pattern as "new".
 */
export async function recordNewTemplates({ project, newClusters, statsBefore, miner, now }) {
  const firstEventAt = statsBefore?.firstEventAt;
  if (!newClusters.length || !firstEventAt || statsBefore.totalLines < WARMUP_LINES) return 0;
  const docs = newClusters
    .filter((c) => c.firstSeen.getTime() - new Date(firstEventAt).getTime() >= WARMUP_MS)
    .map((c) => ({
      projectId: project._id,
      type: 'new_template',
      clusterId: c.clusterId,
      detectedAt: now,
      severity: levelSeverity(c.levels),
      details: {
        template: miner.getCluster(c.clusterId).tokens.join(' '),
        firstSeen: c.firstSeen,
        count: c.count,
        levels: c.levels,
      },
      dedupeKey: `new:${c.clusterId}`,
    }));
  return insertAnomalies(docs);
}

/** Dense per-minute history before `bucketStart`, starting no earlier than firstSeen. */
async function historyBefore(bucket, firstSeen, windowMinutes) {
  const end = bucket.bucketStart.getTime();
  const start = Math.max(end - windowMinutes * MINUTE, floorMinute(firstSeen));
  const rows = await TemplateBucket.find(
    {
      projectId: bucket.projectId,
      clusterId: bucket.clusterId,
      bucketStart: { $gte: new Date(start), $lt: bucket.bucketStart },
    },
    { bucketStart: 1, count: 1 },
  ).lean();
  const byMinute = new Map(rows.map((r) => [r.bucketStart.getTime(), r.count]));
  const history = [];
  for (let t = start; t < end; t += MINUTE) history.push(byMinute.get(t) ?? 0);
  return history;
}

async function lastSpikeAt(bucket) {
  const last = await Anomaly.findOne(
    { projectId: bucket.projectId, clusterId: bucket.clusterId, type: 'spike' },
    { details: 1 },
  )
    .sort({ detectedAt: -1 })
    .lean();
  return last?.details?.bucketStart ?? null;
}

/** Evaluate one candidate bucket; returns an anomaly document or null. */
async function evaluateBucket(bucket, options, now) {
  const template = await Template.findOne(
    { projectId: bucket.projectId, clusterId: bucket.clusterId },
    { firstSeen: 1, text: 1, levelCounts: 1 },
  ).lean();
  if (!template) return null;
  const history = await historyBefore(bucket, template.firstSeen, options.window);
  const result = detectSpike(history, bucket.count, options);
  if (!result.isSpike) return null;
  if (inCooldown(await lastSpikeAt(bucket), bucket.bucketStart, SPIKE_COOLDOWN_MS)) return null;
  const levels = template.levelCounts ?? {};
  return {
    projectId: bucket.projectId,
    type: 'spike',
    clusterId: bucket.clusterId,
    detectedAt: new Date(now),
    severity: result.ratio === null || result.ratio >= 10 || levels.error ? 'high' : 'medium',
    details: {
      template: template.text,
      bucketStart: bucket.bucketStart,
      count: bucket.count,
      baseline: Math.round(result.mean * 10) / 10,
      ratio: result.ratio === null ? null : Math.round(result.ratio * 10) / 10,
    },
    dedupeKey: `spike:${bucket.clusterId}:${bucket.bucketStart.toISOString()}`,
  };
}

/**
 * Spike job body: check every recently *closed* minute bucket that reaches minCount.
 * Buckets are processed oldest first and one at a time, so the cooldown sees the spike
 * created for the previous minute of the same burst.
 * @param {number} [now]
 * @param {Partial<typeof SPIKE_DEFAULTS>} [options]
 * @returns {Promise<{ evaluated: number, created: number }>}
 */
export async function runSpikeDetection(now = Date.now(), options = {}) {
  const opts = { ...SPIKE_DEFAULTS, ...options };
  const openMinute = floorMinute(now);
  const candidates = await TemplateBucket.find({
    bucketStart: {
      $gte: new Date(openMinute - LOOKBACK_MINUTES * MINUTE),
      $lt: new Date(openMinute),
    },
    count: { $gte: opts.minCount },
  })
    .sort({ bucketStart: 1 })
    .lean();
  let created = 0;
  for (const bucket of candidates) {
    const doc = await evaluateBucket(bucket, opts, now);
    if (doc) created += await insertAnomalies([doc]);
  }
  return { evaluated: candidates.length, created };
}

/**
 * @param {unknown} projectId
 * @param {{ status?: string, type?: string, limit: number }} query
 */
export async function listAnomalies(projectId, { status, type, limit }) {
  const filter = { projectId, ...(status && { status }), ...(type && { type }) };
  const [items, open] = await Promise.all([
    Anomaly.find(filter).sort({ detectedAt: -1, _id: -1 }).limit(limit).lean(),
    Anomaly.countDocuments({ projectId, status: 'open' }),
  ]);
  return { items: items.map(toPublicAnomaly), open };
}

/** Acknowledge, resolve or reopen one anomaly of the project (404 otherwise). */
export async function updateAnomalyStatus(projectId, anomalyId, status) {
  const anomaly = mongoose.isValidObjectId(anomalyId)
    ? await Anomaly.findOneAndUpdate(
        { _id: anomalyId, projectId },
        { $set: { status } },
        { new: true },
      ).lean()
    : null;
  if (!anomaly) throw AppError.notFound('Anomaly not found');
  return toPublicAnomaly(anomaly);
}

/** Overview contributor: number of open anomalies. */
export async function anomalyOverview(project) {
  return {
    anomalies: { open: await Anomaly.countDocuments({ projectId: project._id, status: 'open' }) },
  };
}
