/** Shared input limits (one place to change them). */

/** Longer lines are truncated, not rejected: one huge stack frame should not fail a batch. */
export const MAX_LINE_LENGTH = 10_000;

/** Playground: lines per preview request. */
export const MAX_PREVIEW_LINES = 2_000;

/** Ingest: lines per batch and body size (413 above either). */
export const MAX_INGEST_LINES = 5_000;
export const MAX_INGEST_BODY = '5mb';

/** Truncate a line to MAX_LINE_LENGTH characters. @param {string} line */
export const truncateLine = (line) =>
  line.length > MAX_LINE_LENGTH ? line.slice(0, MAX_LINE_LENGTH) : line;
