/**
 * Split a log line into tokens on any run of whitespace.
 * Leading/trailing whitespace is ignored, so an empty or blank line gives [].
 * @param {string} line
 * @returns {string[]}
 */
export function tokenize(line) {
  const trimmed = line.trim();
  return trimmed === '' ? [] : trimmed.split(/\s+/);
}
