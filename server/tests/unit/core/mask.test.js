import { readFileSync } from 'node:fs';
import {
  compileRules,
  isMaskedToken,
  luhnValid,
  maskToken,
  maskTokens,
  redactPII,
} from '../../../src/core/mask.js';
import { tokenize } from '../../../src/core/tokenize.js';

const sample = readFileSync(new URL('../../fixtures/sample.log', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean);

describe('tokenize', () => {
  it('splits on any whitespace and ignores the ends', () => {
    expect(tokenize('  a \t b\n c  ')).toEqual(['a', 'b', 'c']);
  });

  it('returns [] for a blank line', () => {
    expect(tokenize('   ')).toEqual([]);
  });
});

describe('maskToken: built-in rules', () => {
  it.each([
    ['IPv4', '10.0.3.7', '<IP>'],
    ['IPv4 with port', '10.0.3.7:8080', '<IP>:<NUM>'],
    ['UUID', '438a907d-0904-02c8-02d7-c5700893a34b', '<UUID>'],
    ['ISO timestamp', '2026-12-19T10:00:00.601Z', '<TS>'],
    ['date', '2026-12-19', '<TS>'],
    ['time', '10:00:00,123', '<TS>'],
    ['Apache timestamp', '[19/Dec/2026:10:00:00', '[<TS>'],
    ['hex with digits and letters', 'session:ae1f6f2101', 'session:<HEX>'],
    ['0x hex', '0x1f', '<HEX>'],
    ['number', 'code=52', 'code=<NUM>'],
    ['decimal', '3.14s', '<NUM>s'],
    ['email', 'ada@example.com', '<EMAIL>'],
    ['Luhn-valid card', '4111111111111111', '<CARD>'],
    ['dashed card', '4111-1111-1111-1111', '<CARD>'],
  ])('%s: %s → %s', (_name, input, expected) => {
    expect(maskToken(input)).toBe(expected);
  });

  it('leaves a non-Luhn long number to the <NUM> rule', () => {
    expect(luhnValid('4111111111111112')).toBe(false);
    expect(maskToken('4111111111111112')).toBe('<NUM>');
  });

  it('does not treat letter-only words or digit-only numbers as hex', () => {
    expect(maskToken('deadbeef')).toBe('deadbeef');
    expect(maskToken('12345678')).toBe('<NUM>');
  });

  it('applies rules in order so <NUM> cannot break an IP or a timestamp', () => {
    expect(maskToken('from=192.168.1.20')).toBe('from=<IP>');
    expect(maskToken('at=2026-12-19T10:00:00Z')).toBe('at=<TS>');
  });

  it('leaves plain words alone', () => {
    expect(maskTokens(['user', 'logged', 'in'])).toEqual(['user', 'logged', 'in']);
  });
});

describe('custom rules', () => {
  it('apply after the built-ins', () => {
    const rules = compileRules([{ pattern: 'ORD-[A-Z]+', replacement: '<ORDER>' }]);
    expect(maskToken('ORD-ABC', rules)).toBe('<ORDER>');
    // built-ins ran first: digits were already <NUM> when the custom rule saw the token
    expect(maskToken('ORD-12', compileRules([{ pattern: 'ORD-\\d+', replacement: 'X' }]))).toBe(
      'ORD-<NUM>',
    );
  });

  it('cannot split a token: whitespace in a replacement is removed', () => {
    const rules = compileRules([{ pattern: 'foo', replacement: 'a b' }]);
    expect(maskToken('foo', rules)).toBe('ab');
  });
});

describe('token count invariant', () => {
  it('masking never changes the number of tokens (every fixture line)', () => {
    const rules = compileRules([{ pattern: 'session', replacement: '<SESSION>' }]);
    for (const line of sample) {
      const tokens = tokenize(line);
      const masked = maskTokens(tokens, rules);
      expect(masked).toHaveLength(tokens.length);
      expect(masked.every((token) => token.length > 0 && !/\s/.test(token))).toBe(true);
    }
  });
});

describe('isMaskedToken', () => {
  it('recognises the wildcard and placeholders', () => {
    expect(isMaskedToken('<*>')).toBe(true);
    expect(isMaskedToken('code=<NUM>')).toBe(true);
    expect(isMaskedToken('<ip>')).toBe(false);
    expect(isMaskedToken('user')).toBe(false);
  });
});

describe('redactPII', () => {
  it('removes emails, card numbers and IPs but keeps the token count', () => {
    const line = 'charge for ada@example.com card 4111111111111111 from 10.0.0.1 amount 42';
    const redacted = redactPII(line);
    expect(redacted).toBe('charge for <EMAIL> card <CARD> from <IP> amount 42');
    expect(tokenize(redacted)).toHaveLength(tokenize(line).length);
  });
});
