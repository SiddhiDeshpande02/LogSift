import { randomUUID } from 'node:crypto';

const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Give every request an id: reuse a well-formed incoming `X-Request-Id` (so ids follow a
 * request across services), otherwise generate a UUID. The id is echoed in the response
 * header and attached to every log line by pino-http.
 * @type {import('express').RequestHandler}
 */
export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  res.set('X-Request-Id', req.id);
  next();
}
