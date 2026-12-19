import { createHash } from 'node:crypto';
import { API_KEY_PATTERN, generateApiKey, hashApiKey } from '../../src/modules/projects/apiKey.js';

describe('generateApiKey', () => {
  it('produces lsk_ + 32 random bytes in base64url (43 chars)', () => {
    const { key } = generateApiKey();
    expect(key).toMatch(API_KEY_PATTERN);
    expect(key).toHaveLength(4 + 43);
    expect(Buffer.from(key.slice(4), 'base64url')).toHaveLength(32);
  });

  it('stores only the first 8 characters as the display prefix', () => {
    const { key, prefix } = generateApiKey();
    expect(prefix).toBe(key.slice(0, 8));
    expect(prefix.startsWith('lsk_')).toBe(true);
  });

  it('returns the SHA-256 hex digest of the key as the hash', () => {
    const { key, hash } = generateApiKey();
    expect(hash).toBe(createHash('sha256').update(key).digest('hex'));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(key.slice(4));
  });

  it('never repeats a key', () => {
    const keys = new Set(Array.from({ length: 1000 }, () => generateApiKey().key));
    expect(keys.size).toBe(1000);
  });
});

describe('hashApiKey', () => {
  it('is deterministic so the hash can be looked up by index', () => {
    expect(hashApiKey('lsk_abc')).toBe(hashApiKey('lsk_abc'));
    expect(hashApiKey('lsk_abc')).not.toBe(hashApiKey('lsk_abd'));
  });
});
