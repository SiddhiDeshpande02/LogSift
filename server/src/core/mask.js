/**
 * Token-preserving masking. Every rule replaces text *inside* a token and never produces
 * whitespace, so masking can never change the number of tokens in a line. That invariant
 * is what lets parameters be recovered later by position (see params.js).
 */

export const WILDCARD = '<*>';

const NOT_ALNUM_BEFORE = '(?<![0-9A-Za-z])';
const NOT_ALNUM_AFTER = '(?![0-9A-Za-z])';

const TS_RE = new RegExp(
  [
    '\\d{4}-\\d{2}-\\d{2}(?:T\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?',
    '\\d{1,2}/[A-Za-z]{3}/\\d{4}(?::\\d{2}:\\d{2}:\\d{2})?',
    '\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?Z?',
  ].join('|'),
  'g',
);
const UUID_RE = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IP_RE = new RegExp(`(?<![\\d.])(?:${OCTET}\\.){3}${OCTET}(?!\\d|\\.\\d)`, 'g');
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const CARD_RE = /(?<![\d-])\d(?:-?\d){12,18}(?!\d)/g;
// Hex needs at least one digit AND one letter: plain words (deadbeef) and plain numbers
// (12345678) are left for later rules. 0x-prefixed values of any length also count.
const HEX_RE = new RegExp(
  `${NOT_ALNUM_BEFORE}(?:0x[0-9a-fA-F]+|(?=[0-9a-fA-F]*\\d)(?=[0-9a-fA-F]*[a-fA-F])[0-9a-fA-F]{8,})${NOT_ALNUM_AFTER}`,
  'g',
);
const NUM_RE = /\d+(?:\.\d+)?/g;
const PLACEHOLDER_RE = /<[A-Z_*]+>/;

/**
 * Luhn checksum, used to tell real card numbers from other long digit runs.
 * @param {string} digits only 0-9
 * @returns {boolean}
 */
export function luhnValid(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length >= 13 && digits.length <= 19 && sum % 10 === 0;
}

const maskCard = (match) => (luhnValid(match.replace(/-/g, '')) ? '<CARD>' : match);

/** Built-in rules in their required order (see docs/DECISIONS.md D-003). */
export const BUILT_IN_RULES = Object.freeze([
  { name: 'timestamp', re: TS_RE, replacement: '<TS>' },
  { name: 'uuid', re: UUID_RE, replacement: '<UUID>' },
  { name: 'ip', re: IP_RE, replacement: '<IP>' },
  { name: 'email', re: EMAIL_RE, replacement: '<EMAIL>' },
  { name: 'card', re: CARD_RE, replacement: maskCard },
  { name: 'hex', re: HEX_RE, replacement: '<HEX>' },
  { name: 'number', re: NUM_RE, replacement: '<NUM>' },
]);

/**
 * Compile a project's custom rules. Whitespace is removed from replacements so a custom
 * rule can never split a token.
 * @param {{ pattern: string, replacement: string }[]} [rules]
 * @returns {{ re: RegExp, replacement: string }[]}
 */
export function compileRules(rules = []) {
  return rules.map((rule) => ({
    re: new RegExp(rule.pattern, 'g'),
    replacement: rule.replacement.replace(/\s+/g, '') || '<CUSTOM>',
  }));
}

/**
 * Mask one token: built-in rules first, then custom rules.
 * @param {string} token a single whitespace-free token
 * @param {{ re: RegExp, replacement: string }[]} [customRules] from compileRules
 * @returns {string}
 */
export function maskToken(token, customRules = []) {
  let out = token;
  for (const rule of BUILT_IN_RULES) out = out.replace(rule.re, rule.replacement);
  for (const rule of customRules) out = out.replace(rule.re, rule.replacement);
  return out;
}

/**
 * @param {string[]} tokens
 * @param {{ re: RegExp, replacement: string }[]} [customRules]
 * @returns {string[]} same length as the input
 */
export function maskTokens(tokens, customRules = []) {
  return tokens.map((token) => maskToken(token, customRules));
}

/**
 * True for the wildcard and for any token containing a placeholder such as <NUM>.
 * @param {string} token
 */
export function isMaskedToken(token) {
  return token === WILDCARD || PLACEHOLDER_RE.test(token);
}

/**
 * Remove personal data (emails, card numbers, IPv4 addresses) from a raw line before it is
 * stored. None of these patterns contain whitespace, so token positions are unchanged.
 * @param {string} line
 * @returns {string}
 */
export function redactPII(line) {
  return line.replace(EMAIL_RE, '<EMAIL>').replace(CARD_RE, maskCard).replace(IP_RE, '<IP>');
}
