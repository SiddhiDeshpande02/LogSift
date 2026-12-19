import { parseLine } from '../../../src/core/parseLine.js';

describe('parseLine', () => {
  it('reads an ISO timestamp and a level, and keeps the rest as content', () => {
    expect(parseLine('2026-12-19T10:00:00.601Z ERROR payment failed code=52')).toEqual({
      ts: new Date('2026-12-19T10:00:00.601Z'),
      level: 'error',
      offset: 2,
      content: 'payment failed code=52',
    });
  });

  it('reads "date time" timestamps with a comma and treats them as UTC', () => {
    const parsed = parseLine('2026-12-19 10:00:00,250 [WARN] slow query');
    expect(parsed.ts.toISOString()).toBe('2026-12-19T10:00:00.250Z');
    expect(parsed).toMatchObject({ level: 'warn', offset: 3, content: 'slow query' });
  });

  it('keeps an explicit offset', () => {
    expect(parseLine('2026-12-19T10:00:00+05:30 info up').ts.toISOString()).toBe(
      '2026-12-19T04:30:00.000Z',
    );
  });

  it.each([
    ['WARNING:', 'warn'],
    ['level=error', 'error'],
    ['[Fatal]', 'fatal'],
    ['crit', 'fatal'],
    ['DEBUG', 'debug'],
  ])('normalises the level token %s → %s', (token, level) => {
    expect(parseLine(`${token} something happened`).level).toBe(level);
  });

  it('works without timestamp or level', () => {
    expect(parseLine('just a message')).toEqual({
      ts: null,
      level: 'unknown',
      offset: 0,
      content: 'just a message',
    });
  });

  it('mines the whole line when nothing follows the timestamp and level', () => {
    expect(parseLine('2026-12-19T10:00:00Z INFO')).toMatchObject({
      offset: 0,
      content: '2026-12-19T10:00:00Z INFO',
    });
  });

  it('returns ts null for an impossible date', () => {
    expect(parseLine('2026-13-45T99:00:00Z INFO x').ts).toBeNull();
  });
});
