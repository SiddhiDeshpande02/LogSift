import { TemplateMiner } from '../../core/miner.js';
import { Template } from '../templates/template.model.js';

export const IDLE_EVICT_MS = 30 * 60 * 1000;
const cache = new Map();

/** Settings that change how lines are mined; a change forces a rebuild. */
const settingsKey = ({ similarity, depth, maxChildren, maskRules = [] }) =>
  JSON.stringify({ similarity, depth, maxChildren, maskRules });

/**
 * Get the project's in-memory miner, rebuilding it lazily from Template documents on a
 * cache miss (first use, after eviction, after a restart, or after a settings change).
 * Must be called inside the project's queue (see projectQueue.js).
 * @param {{ _id: unknown, settings: object }} project
 * @returns {Promise<TemplateMiner>}
 */
export async function getMiner(project) {
  const id = String(project._id);
  const key = settingsKey(project.settings);
  const hit = cache.get(id);
  if (hit && hit.key === key) {
    hit.lastUsed = Date.now();
    return hit.miner;
  }
  const templates = await Template.find(
    { projectId: project._id },
    { clusterId: 1, tokens: 1, count: 1 },
  ).lean();
  const miner = TemplateMiner.fromTemplates(templates, project.settings);
  cache.set(id, { miner, key, lastUsed: Date.now() });
  return miner;
}

/** Drop one project's miner (after a failed batch, or when the project is deleted). */
export function evictMiner(projectId) {
  cache.delete(String(projectId));
}

/** Drop every miner (simulates a restart in tests). */
export function clearMinerCache() {
  cache.clear();
}

/**
 * Drop miners not used for `idleMs`. Returns how many were evicted.
 * @param {number} [now]
 * @param {number} [idleMs]
 */
export function evictIdleMiners(now = Date.now(), idleMs = IDLE_EVICT_MS) {
  let evicted = 0;
  for (const [id, entry] of cache) {
    if (now - entry.lastUsed >= idleMs) {
      cache.delete(id);
      evicted += 1;
    }
  }
  return evicted;
}

/** Start the periodic idle eviction; returns a stop function. */
export function startMinerEviction(intervalMs = 5 * 60 * 1000) {
  const timer = setInterval(() => evictIdleMiners(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

export const cachedMinerCount = () => cache.size;
