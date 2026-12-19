import { runSpikeDetection } from '../modules/anomalies/anomalies.service.js';

/**
 * Wrap an async task so that overlapping calls are skipped: if a run is still going when the
 * timer fires again (slow database, huge project), the new tick does nothing.
 * @param {() => Promise<unknown>} task
 * @returns {() => Promise<{ skipped: boolean, result?: unknown }>}
 */
export function createGuardedRunner(task) {
  let running = false;
  return async () => {
    if (running) return { skipped: true };
    running = true;
    try {
      return { skipped: false, result: await task() };
    } finally {
      running = false;
    }
  };
}

/**
 * Run spike detection every `intervalMs` (default 60 s), never overlapping.
 * @param {{ logger: import('pino').Logger, intervalMs?: number }} options
 * @returns {() => void} stop function (used on shutdown)
 */
export function startSpikeJob({ logger, intervalMs = 60_000 }) {
  const tick = createGuardedRunner(() => runSpikeDetection());
  const run = async () => {
    try {
      const { skipped, result } = await tick();
      if (skipped) logger.warn('spike job still running; tick skipped');
      else if (result.created) logger.info(result, 'spike job created anomalies');
    } catch (err) {
      logger.error({ err }, 'spike job failed');
    }
  };
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}
