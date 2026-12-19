import { detectSpike, ewma, inCooldown } from '../../../src/core/spike.js';

const flat = (value, n = 60) => Array.from({ length: n }, () => value);

describe('ewma', () => {
  it('gives mean = value and std = 0 for a constant series', () => {
    expect(ewma(flat(5), 0.3)).toEqual({ mean: 5, std: 0 });
  });

  it('moves the mean towards recent values', () => {
    const { mean } = ewma([0, 0, 0, 10, 10, 10], 0.3);
    expect(mean).toBeGreaterThan(5);
    expect(mean).toBeLessThan(10);
  });
});

describe('detectSpike', () => {
  it('flat traffic gives no spike', () => {
    expect(detectSpike(flat(10), 11).isSpike).toBe(false);
  });

  it('a burst far above the baseline is a spike', () => {
    const result = detectSpike(flat(10), 80);
    expect(result.isSpike).toBe(true);
    expect(result.ratio).toBeCloseTo(8);
    expect(result.checks).toEqual({ minCount: true, ratio: true, sigma: true });
  });

  it('a burst below minCount is ignored even if the ratio is huge', () => {
    const result = detectSpike(flat(1), 15);
    expect(result.isSpike).toBe(false);
    expect(result.checks.minCount).toBe(false);
    expect(result.checks.ratio).toBe(true);
  });

  it('gradual growth is not a spike', () => {
    const growing = Array.from({ length: 60 }, (_, i) => 10 + i);
    expect(detectSpike(growing, 71).isSpike).toBe(false);
  });

  it('a noisy template needs a jump beyond mean + sigma × std', () => {
    const noisy = Array.from({ length: 60 }, (_, i) => (i % 2 === 0 ? 2 : 40));
    const result = detectSpike(noisy, 65);
    expect(result.checks.sigma).toBe(false);
    expect(result.isSpike).toBe(false);
  });

  it('a template that was silent and suddenly fires is a spike', () => {
    const result = detectSpike(flat(0), 50);
    expect(result.isSpike).toBe(true);
    expect(result.ratio).toBeNull();
  });

  it('needs at least minHistory buckets', () => {
    expect(detectSpike(flat(1, 5), 500)).toMatchObject({
      isSpike: false,
      reason: 'insufficient_history',
    });
  });

  it('only uses the last `window` buckets', () => {
    const history = [...flat(1000, 100), ...flat(5, 60)];
    expect(detectSpike(history, 100).isSpike).toBe(true);
  });
});

describe('inCooldown', () => {
  const t = Date.parse('2026-12-19T10:00:00Z');
  const fifteen = 15 * 60_000;

  it('holds within the cooldown window', () => {
    expect(inCooldown(t, t + 14 * 60_000, fifteen)).toBe(true);
  });

  it('ends after the cooldown window', () => {
    expect(inCooldown(t, t + fifteen, fifteen)).toBe(false);
  });

  it('is false when there was no previous spike', () => {
    expect(inCooldown(null, t, fifteen)).toBe(false);
  });
});
