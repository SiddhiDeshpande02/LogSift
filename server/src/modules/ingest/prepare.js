import { redactPII } from '../../core/mask.js';
import { parseLine } from '../../core/parseLine.js';
import { truncateLine } from '../../lib/limits.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_FUTURE_MS = 5 * MINUTE;
const MAX_SAMPLE_LENGTH = 500;

/** Floor a timestamp to the start of its minute (bucket key). */
export const minuteOf = (date) => Math.floor(date.getTime() / MINUTE) * MINUTE;

/**
 * Use the line's own timestamp only if it is plausible: not older than retention (it would
 * expire at once) and not more than 5 minutes in the future (clock skew). Otherwise use
 * the receipt time.
 */
function chooseTs(parsedTs, now, retentionDays) {
  const t = parsedTs?.getTime();
  const ok = t !== undefined && t >= now.getTime() - retentionDays * DAY;
  return ok && t <= now.getTime() + MAX_FUTURE_MS ? parsedTs : null;
}

function accumulate(clusters, result, event) {
  const entry = clusters.get(result.clusterId) ?? {
    clusterId: result.clusterId,
    isNew: false,
    count: 0,
    levels: {},
    firstSeen: event.ts,
    lastSeen: event.ts,
    samples: [],
    buckets: new Map(),
  };
  entry.isNew ||= result.isNew;
  entry.count += 1;
  entry.levels[event.level] = (entry.levels[event.level] ?? 0) + 1;
  if (event.ts < entry.firstSeen) entry.firstSeen = event.ts;
  if (event.ts > entry.lastSeen) entry.lastSeen = event.ts;
  if (entry.samples.length < 5) entry.samples.push(event.raw.slice(0, MAX_SAMPLE_LENGTH));
  const minute = minuteOf(event.ts);
  entry.buckets.set(minute, (entry.buckets.get(minute) ?? 0) + 1);
  clusters.set(result.clusterId, entry);
}

/**
 * Parse, mine and aggregate one batch in memory. No database access: the caller persists
 * the returned events and per-cluster aggregates.
 * @param {import('../../core/miner.js').TemplateMiner} miner the project's miner (mutated)
 * @param {{ retentionDays: number, redactPII: boolean }} settings
 * @param {string[]} lines
 * @param {Date} now receipt time
 */
export function prepareBatch(miner, settings, lines, now) {
  const events = [];
  const clusters = new Map();
  let adjustedTimestamps = 0;
  let skipped = 0;
  for (const rawLine of lines) {
    const line = truncateLine(rawLine).trim();
    const parsed = parseLine(line);
    const result = parsed.content ? miner.insert(parsed.content) : null;
    if (!result) {
      skipped += 1;
      continue;
    }
    const ts = chooseTs(parsed.ts, now, settings.retentionDays) ?? now;
    if (ts === now) adjustedTimestamps += 1;
    const raw = settings.redactPII ? redactPII(line) : line;
    const event = {
      clusterId: result.clusterId,
      ts,
      level: parsed.level,
      raw,
      offset: parsed.offset,
    };
    events.push(event);
    accumulate(clusters, result, event);
  }
  return { events, clusters, adjustedTimestamps, skipped };
}
