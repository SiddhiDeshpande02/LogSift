/**
 * Spike detection on per-minute counts. Pure: the caller supplies a dense history
 * (missing minutes filled with 0, see docs/DECISIONS.md D-004).
 */

export const SPIKE_DEFAULTS = Object.freeze({
  minCount: 20,
  sigma: 3,
  minRatio: 3,
  alpha: 0.3,
  window: 60,
  minHistory: 10,
});

/**
 * Exponentially weighted mean and standard deviation. Recent buckets weigh more, so the
 * baseline follows slow trends (gradual growth is not a spike).
 * @param {number[]} values oldest first, at least one value
 * @param {number} alpha weight of each new value, 0..1
 * @returns {{ mean: number, std: number }}
 */
export function ewma(values, alpha) {
  let mean = values[0];
  let variance = 0;
  for (let i = 1; i < values.length; i += 1) {
    const diff = values[i] - mean;
    const increment = alpha * diff;
    mean += increment;
    variance = (1 - alpha) * (variance + diff * increment);
  }
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Decide whether `current` is a spike against the previous buckets.
 * All three guards must pass: an absolute floor (minCount), a relative jump (minRatio × mean)
 * and a statistical one (mean + sigma × std). Together they keep tiny or noisy templates quiet.
 * @param {number[]} history previous bucket counts, oldest first (last `window` are used)
 * @param {number} current count in the bucket being evaluated
 * @param {Partial<typeof SPIKE_DEFAULTS>} [options]
 */
export function detectSpike(history, current, options = {}) {
  const o = { ...SPIKE_DEFAULTS, ...options };
  const window = history.slice(-o.window);
  if (window.length < o.minHistory) {
    return { isSpike: false, reason: 'insufficient_history', mean: null, std: null, ratio: null };
  }
  const { mean, std } = ewma(window, o.alpha);
  const checks = {
    minCount: current >= o.minCount,
    ratio: current >= o.minRatio * mean,
    sigma: current > mean + o.sigma * std,
  };
  const isSpike = checks.minCount && checks.ratio && checks.sigma;
  const ratio = mean > 0 ? current / mean : null;
  return { isSpike, reason: isSpike ? 'spike' : 'within_baseline', mean, std, ratio, checks };
}

/**
 * True while a template is still cooling down after its previous spike.
 * @param {Date | number | null | undefined} lastSpikeAt
 * @param {Date | number} at time of the bucket being evaluated
 * @param {number} cooldownMs
 */
export function inCooldown(lastSpikeAt, at, cooldownMs) {
  if (lastSpikeAt === null || lastSpikeAt === undefined) return false;
  return new Date(at).getTime() - new Date(lastSpikeAt).getTime() < cooldownMs;
}
