import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { AppError } from '../../lib/AppError.js';
import { LogEvent } from '../events/logEvent.model.js';
import { Project } from '../projects/project.model.js';
import { Template } from '../templates/template.model.js';
import { TemplateBucket } from '../templates/templateBucket.model.js';
import { IngestBatch } from './ingestBatch.model.js';
import { evictMiner, getMiner } from './minerRegistry.js';
import { prepareBatch } from './prepare.js';
import { runExclusive } from './projectQueue.js';

const DAY = 24 * 60 * 60 * 1000;
const afterRetention = (date, days) => new Date(new Date(date).getTime() + days * DAY);

/** Hooks run after a batch is persisted (Phase 6 registers new-pattern detection here). */
const afterBatchHooks = new Set();
export const onBatchPersisted = (hook) => afterBatchHooks.add(hook);

/** 1. Templates: upsert + $inc, so counters stay correct across batches and restarts. */
function persistTemplates(projectId, miner, clusters) {
  const ops = [...clusters.values()].map((c) => {
    const tokens = miner.getCluster(c.clusterId).tokens;
    const levelIncs = Object.fromEntries(
      Object.entries(c.levels).map(([level, n]) => [`levelCounts.${level}`, n]),
    );
    return {
      updateOne: {
        filter: { projectId, clusterId: c.clusterId },
        update: {
          $set: { tokens, text: tokens.join(' ') },
          $inc: { count: c.count, ...levelIncs },
          $min: { firstSeen: c.firstSeen },
          $max: { lastSeen: c.lastSeen },
          $push: { samples: { $each: c.samples, $slice: -5 } },
        },
        upsert: true,
      },
    };
  });
  return ops.length ? Template.bulkWrite(ops, { ordered: false }) : null;
}

/**
 * Deterministic event ids for a client batchId: a retry of a half-written batch re-inserts
 * the same _ids, and the duplicates are ignored instead of stored twice.
 */
const eventId = (projectId, batchId, index) =>
  new mongoose.Types.ObjectId(
    createHash('sha1').update(`${projectId}:${batchId}:${index}`).digest('hex').slice(0, 24),
  );

/** 2. Events: unordered insertMany; duplicate-key errors from a retried batch are ignored. */
async function persistEvents(projectId, events, { batchId, source, retentionDays }) {
  const docs = events.map((e, i) => ({
    ...(batchId && { _id: eventId(projectId, batchId, i) }),
    projectId,
    ...e,
    source: source ?? null,
    expireAt: afterRetention(e.ts, retentionDays),
  }));
  try {
    if (docs.length) await LogEvent.insertMany(docs, { ordered: false, lean: true });
  } catch (err) {
    const writeErrors = err.writeErrors ?? [];
    if (!writeErrors.length || writeErrors.some((w) => (w.code ?? w.err?.code) !== 11000)) {
      throw err;
    }
  }
}

/** 3. Buckets: one $inc upsert per (template, minute). */
function persistBuckets(projectId, clusters, retentionDays) {
  const ops = [];
  for (const c of clusters.values()) {
    for (const [minute, n] of c.buckets) {
      ops.push({
        updateOne: {
          filter: { projectId, clusterId: c.clusterId, bucketStart: new Date(minute) },
          update: { $inc: { count: n }, $max: { expireAt: afterRetention(minute, retentionDays) } },
          upsert: true,
        },
      });
    }
  }
  return ops.length ? TemplateBucket.bulkWrite(ops, { ordered: false }) : null;
}

/** Update project totals; returns the stats as they were *before* this batch. */
async function updateProjectStats(projectId, events) {
  if (!events.length) return null;
  const times = events.map((e) => e.ts.getTime());
  const first = new Date(Math.min(...times));
  const last = new Date(Math.max(...times));
  // Pipeline update: a missing *or null* value counts as "this batch". A plain $min would
  // keep null forever, because MongoDB orders null below every date (BUG_LOG #2).
  const before = await Project.findOneAndUpdate(
    { _id: projectId },
    [
      {
        $set: {
          'stats.totalLines': { $add: [{ $ifNull: ['$stats.totalLines', 0] }, events.length] },
          'stats.firstEventAt': { $min: [{ $ifNull: ['$stats.firstEventAt', first] }, first] },
          'stats.lastEventAt': { $max: [{ $ifNull: ['$stats.lastEventAt', last] }, last] },
        },
      },
    ],
    { new: false, projection: { stats: 1 } },
  ).lean();
  return before?.stats ?? null;
}

/**
 * Claim a batchId. Returns the stored result if the batch was already processed, so a
 * retry is answered without counting anything twice.
 */
async function claimBatch(projectId, batchId) {
  try {
    await IngestBatch.create({ projectId, batchId });
    return null;
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
  const existing = await IngestBatch.findOne({ projectId, batchId }).lean();
  if (existing?.status === 'done') return { ...existing.result, batchId, duplicate: true };
  throw AppError.conflict('BATCH_IN_PROGRESS', 'This batchId is already being processed');
}

async function processLines(project, { lines, batchId, source }, now) {
  const { _id: projectId, settings } = project;
  const miner = await getMiner(project);
  const batch = prepareBatch(miner, settings, lines, now);
  const opts = { batchId, source, retentionDays: settings.retentionDays };
  await persistTemplates(projectId, miner, batch.clusters);
  await persistEvents(projectId, batch.events, opts);
  await persistBuckets(projectId, batch.clusters, settings.retentionDays);
  const statsBefore = await updateProjectStats(projectId, batch.events);
  const newClusters = [...batch.clusters.values()].filter((c) => c.isNew);
  for (const hook of afterBatchHooks) await hook({ project, newClusters, statsBefore, miner, now });
  return {
    accepted: batch.events.length,
    skipped: batch.skipped,
    receiptTimeUsed: batch.adjustedTimestamps,
    templates: batch.clusters.size,
    newTemplates: newClusters.length,
  };
}

/**
 * Ingest one batch for a project. Batches of the same project run one at a time.
 * Persistence order: templates → events → buckets → project stats (see DECISIONS D-020).
 * @param {{ _id: unknown, settings: object }} project resolved from the API key
 * @param {{ lines: string[], batchId?: string, source?: string }} input
 * @param {Date} [now]
 */
export function ingestBatch(project, input, now = new Date()) {
  const { _id: projectId } = project;
  return runExclusive(String(projectId), async () => {
    if (input.batchId) {
      const previous = await claimBatch(projectId, input.batchId);
      if (previous) return previous;
    }
    try {
      const result = await processLines(project, input, now);
      if (input.batchId) {
        await IngestBatch.updateOne(
          { projectId, batchId: input.batchId },
          { $set: { status: 'done', result } },
        );
      }
      return { ...result, batchId: input.batchId ?? null, duplicate: false };
    } catch (err) {
      evictMiner(projectId); // the in-memory tree may be ahead of the database now
      if (input.batchId) await IngestBatch.deleteOne({ projectId, batchId: input.batchId });
      throw err;
    }
  });
}
