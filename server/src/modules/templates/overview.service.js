import { Template } from './template.model.js';
import { getTimeline, toPublicTemplate } from './templates.service.js';

const DAY = 24 * 60 * 60 * 1000;

/** Extra overview fields contributed by other modules (Phase 6 adds open anomalies). */
const contributors = new Set();
export const addOverviewContributor = (fn) => contributors.add(fn);

/** Total error + fatal lines across the project's templates. */
async function countErrorLines(projectId) {
  const [row] = await Template.aggregate([
    { $match: { projectId } },
    {
      $group: {
        _id: null,
        errors: {
          $sum: {
            $add: [{ $ifNull: ['$levelCounts.error', 0] }, { $ifNull: ['$levelCounts.fatal', 0] }],
          },
        },
      },
    },
  ]);
  return row?.errors ?? 0;
}

/**
 * Everything the overview screen needs in one call.
 * @param {{ _id: unknown, stats?: object }} project lean project (from requireProject)
 * @param {string} rangeName chart range preset
 */
export async function getOverview(project, rangeName, now = Date.now()) {
  const projectId = project._id;
  const lines = project.stats?.totalLines ?? 0;
  const [templates, newTemplates24h, errorLines, volume, top] = await Promise.all([
    Template.countDocuments({ projectId }),
    Template.countDocuments({ projectId, firstSeen: { $gte: new Date(now - DAY) } }),
    countErrorLines(projectId),
    getTimeline(projectId, null, rangeName, now),
    Template.find({ projectId }).sort({ count: -1, _id: -1 }).limit(10).lean(),
  ]);
  const extra = Object.assign(
    {},
    ...(await Promise.all([...contributors].map((fn) => fn(project)))),
  );
  return {
    totals: {
      lines,
      templates,
      compressionRatio: templates ? Math.round((lines / templates) * 10) / 10 : 0,
      errorLines,
      errorRate: lines ? errorLines / lines : 0,
      newTemplates24h,
    },
    firstEventAt: project.stats?.firstEventAt ?? null,
    lastEventAt: project.stats?.lastEventAt ?? null,
    volume,
    topTemplates: top.map(toPublicTemplate),
    ...extra,
  };
}
