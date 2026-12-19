import { AppError } from '../../lib/AppError.js';
import { escapeRegex } from '../../lib/escapeRegex.js';
import { fillSeries, resolveRange } from '../../lib/timeRange.js';
import { Template } from './template.model.js';
import { TemplateBucket } from './templateBucket.model.js';

const CLUSTER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public shape of a template; `id` is the clusterId used in URLs. */
export function toPublicTemplate(t) {
  return {
    id: t.clusterId,
    text: t.text,
    tokens: t.tokens,
    count: t.count,
    firstSeen: t.firstSeen,
    lastSeen: t.lastSeen,
    levelCounts: t.levelCounts ?? {},
    samples: t.samples ?? [],
    status: t.status,
    label: t.label ?? null,
  };
}

/**
 * Paged, sorted, filtered template list. `q` is matched literally (escaped) against the
 * template text; `level` keeps templates that have at least one line of that level.
 * @param {unknown} projectId
 * @param {import('zod').infer<typeof import('./templates.schemas.js').listTemplatesQuery>} query
 */
export async function listTemplates(projectId, { sort, order, level, q, status, page, limit }) {
  const filter = { projectId };
  if (status !== 'all') filter.status = status;
  if (level) filter[`levelCounts.${level}`] = { $gt: 0 };
  if (q) filter.text = { $regex: escapeRegex(q), $options: 'i' };
  const direction = order === 'asc' ? 1 : -1;
  const [items, total] = await Promise.all([
    Template.find(filter)
      .sort({ [sort]: direction, _id: direction }) // _id makes the order total: stable pages
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Template.countDocuments(filter),
  ]);
  return { items: items.map(toPublicTemplate), page, limit, total };
}

/**
 * One template of the project, or 404 (also for a malformed id).
 * @returns {Promise<object>} the lean Template document
 */
export async function findTemplate(projectId, clusterId) {
  const template = CLUSTER_ID.test(clusterId)
    ? await Template.findOne({ projectId, clusterId }).lean()
    : null;
  if (!template) throw AppError.notFound('Template not found');
  return template;
}

/**
 * Counts over time from the pre-aggregated minute buckets (never from raw events).
 * @param {unknown} projectId
 * @param {string | null} clusterId null for the whole project
 * @param {string} rangeName one of RANGE_NAMES
 */
export async function getTimeline(projectId, clusterId, rangeName, now = Date.now()) {
  const range = resolveRange(rangeName, now);
  const rows = await TemplateBucket.aggregate([
    {
      $match: {
        projectId,
        ...(clusterId && { clusterId }),
        bucketStart: { $gte: range.from, $lt: range.to },
      },
    },
    {
      $group: {
        _id: { $dateTrunc: { date: '$bucketStart', unit: range.unit, binSize: range.binSize } },
        count: { $sum: '$count' },
      },
    },
  ]);
  return { range: rangeName, stepMs: range.stepMs, points: fillSeries(rows, range) };
}
