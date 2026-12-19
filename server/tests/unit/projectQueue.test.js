import { activeQueues, runExclusive } from '../../src/modules/ingest/projectQueue.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('runExclusive', () => {
  it('runs tasks with the same key one at a time, in arrival order', async () => {
    const log = [];
    const task = (name, ms) => async () => {
      log.push(`start ${name}`);
      await delay(ms);
      log.push(`end ${name}`);
      return name;
    };
    const results = await Promise.all([
      runExclusive('p1', task('a', 20)),
      runExclusive('p1', task('b', 1)),
    ]);
    expect(results).toEqual(['a', 'b']);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('runs different keys in parallel', async () => {
    const log = [];
    await Promise.all([
      runExclusive('x', async () => {
        log.push('x start');
        await delay(20);
        log.push('x end');
      }),
      runExclusive('y', async () => {
        log.push('y start');
      }),
    ]);
    expect(log).toEqual(['x start', 'y start', 'x end']);
  });

  it('a failing task rejects its own promise but does not block the next one', async () => {
    const failed = runExclusive('p2', async () => {
      throw new Error('boom');
    });
    const next = runExclusive('p2', async () => 'still runs');
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('still runs');
  });

  it('forgets a key once its queue is empty', async () => {
    await runExclusive('p3', async () => {});
    await delay(0);
    expect(activeQueues()).toBe(0);
  });
});
