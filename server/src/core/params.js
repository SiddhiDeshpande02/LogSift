import { isMaskedToken } from './mask.js';
import { tokenize } from './tokenize.js';

/**
 * Recover the variable values of a line from its template. Because masking never changes
 * the token count, position i of the template lines up with position i of the raw line.
 * @param {string | string[]} template template text or its tokens
 * @param {string} rawLine the original (possibly PII-redacted) message
 * @returns {{ position: number, value: string }[] | null} null if the lengths differ
 */
export function extractParams(template, rawLine) {
  const templateTokens = Array.isArray(template) ? template : tokenize(template);
  const rawTokens = tokenize(rawLine);
  if (templateTokens.length !== rawTokens.length) return null;
  const params = [];
  templateTokens.forEach((token, position) => {
    if (isMaskedToken(token)) params.push({ position, value: rawTokens[position] });
  });
  return params;
}
