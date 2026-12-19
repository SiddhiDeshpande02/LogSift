import pino from 'pino';
import { getConfig } from './env.js';

/**
 * Paths pino replaces with "[REDACTED]". Secrets must never reach the logs, even when a
 * whole request or error object is logged by accident.
 */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers["x-api-key"]',
  'req.headers.cookie',
  '*.password',
  '*.passwordHash',
  '*.apiKey',
  '*.apiKeyHash',
  '*.token',
];

/** Shared application logger (JSON lines on stdout). */
export const logger = pino({
  level: getConfig().logLevel,
  base: { service: 'logsift-api' },
  redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
});
