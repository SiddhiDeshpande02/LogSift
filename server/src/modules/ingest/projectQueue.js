/**
 * Per-key promise queue: tasks with the same key run one at a time, in arrival order;
 * tasks with different keys run in parallel.
 *
 * Why: a project's miner is shared mutable state, and its Template counters are updated
 * from that state. Two batches interleaving on the same project could each create a new
 * cluster for the same pattern. Serialising per project removes that race without a lock
 * across projects.
 */
const tails = new Map();

/**
 * @template T
 * @param {string} key usually the project id
 * @param {() => Promise<T>} task
 * @returns {Promise<T>} settles with the task's own result or error
 */
export function runExclusive(key, task) {
  const previous = tails.get(key) ?? Promise.resolve();
  const run = previous.then(() => task());
  const tail = run.catch(() => {});
  tails.set(key, tail);
  tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key);
  });
  return run;
}

/** Number of keys with queued or running work (for tests and diagnostics). */
export const activeQueues = () => tails.size;
