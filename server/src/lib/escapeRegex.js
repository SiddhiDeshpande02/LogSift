/**
 * Escape user text for use inside a RegExp, so "a.b*" searches for those literal characters
 * instead of running as a pattern (and cannot be used for catastrophic backtracking).
 * @param {string} text
 */
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
