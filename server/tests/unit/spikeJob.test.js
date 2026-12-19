import { createGuardedRunner } from '../../src/jobs/spikeJob.js';

describe('createGuardedRunner', () => {
  it('skips a tick while the previous run is still going', async () => {
    let release;
    let calls = 0;
    const tick = createGuardedRunner(() => {
      calls += 1;
      return new Promise((resolve) => {
        release = () => resolve('done');
      });
    });
    const first = tick();
    expect(await tick()).toEqual({ skipped: true });
    release();
    expect(await first).toEqual({ skipped: false, result: 'done' });
    expect(calls).toBe(1);
  });

  it('runs again after a run finishes, even if it failed', async () => {
    let fail = true;
    const tick = createGuardedRunner(async () => {
      if (fail) throw new Error('db down');
      return 'ok';
    });
    await expect(tick()).rejects.toThrow('db down');
    fail = false;
    expect(await tick()).toEqual({ skipped: false, result: 'ok' });
  });
});
