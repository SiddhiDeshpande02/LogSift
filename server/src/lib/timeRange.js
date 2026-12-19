const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Chart range presets. Each keeps a chart under ~360 points; bucket size grows with range.
 * `unit`/`binSize` are passed to MongoDB $dateTrunc, `stepMs` is the same size in ms.
 */
export const RANGES = Object.freeze({
  '1h': { spanMs: HOUR, unit: 'minute', binSize: 1, stepMs: MINUTE },
  '6h': { spanMs: 6 * HOUR, unit: 'minute', binSize: 5, stepMs: 5 * MINUTE },
  '24h': { spanMs: 24 * HOUR, unit: 'minute', binSize: 15, stepMs: 15 * MINUTE },
  '7d': { spanMs: 7 * 24 * HOUR, unit: 'hour', binSize: 2, stepMs: 2 * HOUR },
});
export const RANGE_NAMES = Object.keys(RANGES);

/**
 * Resolve a preset to aligned [from, to) bounds. Bins are aligned to multiples of the step
 * since the epoch, which matches how $dateTrunc aligns minute/hour bins.
 * @param {keyof typeof RANGES} name
 * @param {number} [now]
 */
export function resolveRange(name, now = Date.now()) {
  const range = RANGES[name];
  const to = Math.floor(now / range.stepMs) * range.stepMs + range.stepMs;
  return { ...range, name, from: new Date(to - range.spanMs), to: new Date(to) };
}

/**
 * Turn sparse aggregation rows into a dense series with zeros, so charts show gaps as 0.
 * @param {{ _id: Date, count: number }[]} rows
 * @param {ReturnType<typeof resolveRange>} range
 * @returns {{ t: string, count: number }[]}
 */
export function fillSeries(rows, range) {
  const byTime = new Map(rows.map((row) => [new Date(row._id).getTime(), row.count]));
  const points = [];
  for (let t = range.from.getTime(); t < range.to.getTime(); t += range.stepMs) {
    points.push({ t: new Date(t).toISOString(), count: byTime.get(t) ?? 0 });
  }
  return points;
}
