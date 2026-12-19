import { createHash, randomBytes } from 'node:crypto';

export const API_KEY_PREFIX = 'lsk_';
export const DISPLAY_PREFIX_LENGTH = 8;
/** lsk_ + 32 random bytes as base64url (43 chars, no padding). */
export const API_KEY_PATTERN = /^lsk_[A-Za-z0-9_-]{43}$/;

/**
 * SHA-256 of the key as hex. A fast hash is safe here because the key carries 256 bits of
 * randomness: brute-forcing it is infeasible no matter how fast the hash is. It also lets
 * the ingest path find a project with one indexed lookup (see docs/DECISIONS.md D-001).
 * @param {string} key
 * @returns {string} 64 hex chars
 */
export function hashApiKey(key) {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

/**
 * Create a new API key. Only `hash` and `prefix` are stored; `key` is returned to the
 * user once and then forgotten by the server.
 * @returns {{ key: string, hash: string, prefix: string }}
 */
export function generateApiKey() {
  const key = API_KEY_PREFIX + randomBytes(32).toString('base64url');
  return { key, hash: hashApiKey(key), prefix: key.slice(0, DISPLAY_PREFIX_LENGTH) };
}
