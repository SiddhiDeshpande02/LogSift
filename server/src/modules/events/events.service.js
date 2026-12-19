import mongoose from 'mongoose';
import { extractParams } from '../../core/params.js';
import { tokenize } from '../../core/tokenize.js';
import { AppError } from '../../lib/AppError.js';
import { LogEvent } from './logEvent.model.js';

/** Cursor = base64url JSON of the last row's (ts, _id): opaque to clients, stable to us. */
const encodeCursor = (event) =>
  Buffer.from(JSON.stringify({ ts: event.ts.getTime(), id: String(event._id) })).toString(
    'base64url',
  );

function decodeCursor(cursor) {
  try {
    const { ts, id } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!Number.isFinite(ts) || !mongoose.isValidObjectId(id)) throw new Error('bad cursor');
    return { ts: new Date(ts), id: new mongoose.Types.ObjectId(id) };
  } catch {
    throw AppError.badRequest('Request validation failed', [
      { location: 'query', field: 'cursor', message: 'Invalid cursor' },
    ]);
  }
}

/**
 * Newest-first events of one template, with keyset pagination on (ts, _id): no skips, so
 * deep pages stay fast and rows never repeat or vanish between pages.
 * Parameters are computed on read from the stored raw line and the current template.
 * @param {unknown} projectId
 * @param {{ clusterId: string, tokens: string[] }} template
 * @param {{ limit: number, cursor?: string }} page
 */
export async function listTemplateEvents(projectId, template, { limit, cursor }) {
  const filter = { projectId, clusterId: template.clusterId };
  if (cursor) {
    const c = decodeCursor(cursor);
    filter.$or = [{ ts: { $lt: c.ts } }, { ts: c.ts, _id: { $lt: c.id } }];
  }
  const rows = await LogEvent.find(filter)
    .sort({ ts: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = rows.slice(0, limit);
  return {
    items: page.map((e) => ({
      id: String(e._id),
      ts: e.ts,
      level: e.level,
      raw: e.raw,
      source: e.source,
      params: extractParams(template.tokens, tokenize(e.raw).slice(e.offset).join(' ')) ?? [],
    })),
    nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
  };
}
