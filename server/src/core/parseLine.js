import { tokenize } from './tokenize.js';

const ISO_FULL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const TIME_ONLY = /^\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/;

const LEVELS = Object.freeze({
  trace: 'trace',
  debug: 'debug',
  info: 'info',
  notice: 'info',
  warn: 'warn',
  warning: 'warn',
  error: 'error',
  err: 'error',
  fatal: 'fatal',
  critical: 'fatal',
  crit: 'fatal',
});

const stripBrackets = (token = '') => token.replace(/^[[(]|[\])]:?$|:$/g, '');

/** Parse an ISO-like timestamp; a value without a zone is treated as UTC. */
function toDate(text) {
  const iso = text.replace(',', '.');
  const date = new Date(HAS_ZONE.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Leading timestamp: one ISO token, or a date token followed by a time token. */
function readTimestamp(tokens) {
  const first = stripBrackets(tokens[0]);
  if (ISO_FULL.test(first)) return { ts: toDate(first), used: 1 };
  const second = stripBrackets(tokens[1]);
  if (DATE_ONLY.test(first) && TIME_ONLY.test(second)) {
    return { ts: toDate(`${first}T${second}`), used: 2 };
  }
  return { ts: null, used: 0 };
}

/** Level token such as INFO, [warn], ERROR: or level=error. */
function readLevel(token) {
  if (!token) return null;
  const word = stripBrackets(token)
    .replace(/^level=/i, '')
    .toLowerCase();
  return LEVELS[word] ?? null;
}

/**
 * Split a raw line into timestamp, level and message content. Only the content is mined,
 * so the varying timestamp and the level do not dominate template similarity.
 * @param {string} line
 * @returns {{ ts: Date | null, level: string, offset: number, content: string }}
 *   offset = number of leading tokens removed (used to line up parameters later)
 */
export function parseLine(line) {
  const tokens = tokenize(line);
  const { ts, used } = readTimestamp(tokens);
  const level = readLevel(tokens[used]);
  let offset = used + (level ? 1 : 0);
  if (offset >= tokens.length) offset = 0; // nothing left: mine the whole line
  return { ts, level: level ?? 'unknown', offset, content: tokens.slice(offset).join(' ') };
}
