/**
 * Regenerates tests/fixtures/sample.log: 200 lines drawn from 12 known patterns.
 * Deterministic (seeded PRNG), so the committed fixture can always be reproduced:
 *   node tests/fixtures/generate-sample.js
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Small seeded PRNG (mulberry32). */
export function prng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = prng(42);
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (list) => list[int(0, list.length - 1)];
const ip = () => `10.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`;
const hex = () => `a${Array.from({ length: 8 }, () => int(0, 15).toString(16)).join('')}1`;
const uuid = () =>
  [8, 4, 4, 4, 12]
    .map((n) => Array.from({ length: n }, () => int(0, 15).toString(16)).join(''))
    .join('-');

/** The 12 patterns: [level, generator]. */
export const PATTERNS = [
  ['INFO', () => `user ${int(1, 9999)} logged in from ${ip()}`],
  ['INFO', () => `user ${int(1, 9999)} logged out after ${int(1, 3600)} seconds`],
  ['WARN', () => `disk usage at ${int(80, 99)}% on volume /dev/sd${pick(['a', 'b'])}${int(1, 4)}`],
  ['ERROR', () => `payment ${uuid()} failed: card declined code=${int(1, 60)}`],
  [
    'INFO',
    () => `GET /api/orders/${int(1, 99999)} returned ${pick([200, 304])} in ${int(2, 900)}ms`,
  ],
  ['INFO', () => `POST /api/checkout returned ${pick([201, 400])} in ${int(20, 1500)}ms`],
  ['DEBUG', () => `cache miss for key session:${hex()}`],
  ['WARN', () => `connection pool exhausted, waiting ${int(5, 500)}ms for a free connection`],
  [
    'INFO',
    () =>
      `completed job ${pick(['send-emails', 'rebuild-index', 'cleanup'])} in ${int(10, 9000)}ms with ${int(0, 5000)} records`,
  ],
  ['WARN', () => `retrying request to ${ip()}:${int(1000, 9999)} attempt ${int(1, 4)} of 5`],
  [
    'INFO',
    () =>
      `order ${int(1, 99999)} shipped to ${pick(['Paris', 'Berlin', 'Pune', 'Austin'])} via ${pick(['DHL', 'UPS', 'FedEx'])}`,
  ],
  [
    'ERROR',
    () =>
      `failed to parse config file /etc/app/${pick(['db', 'cache', 'auth'])}.yaml: unexpected token at line ${int(1, 300)}`,
  ],
];

function generate(count) {
  const start = Date.parse('2026-12-19T10:00:00.000Z');
  return Array.from({ length: count }, (_, i) => {
    const [level, make] = PATTERNS[i < PATTERNS.length ? i : int(0, PATTERNS.length - 1)];
    const ts = new Date(start + i * 1500 + int(0, 999)).toISOString();
    return `${ts} ${level} ${make()}`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = fileURLToPath(new URL('./sample.log', import.meta.url));
  writeFileSync(out, `${generate(200).join('\n')}\n`);
}
