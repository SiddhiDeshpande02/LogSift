import { z } from 'zod';
import { RANGE_NAMES } from '../../lib/timeRange.js';

export const LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'unknown'];

export const listTemplatesQuery = z
  .object({
    sort: z.enum(['count', 'lastSeen', 'firstSeen']).default('count'),
    order: z.enum(['asc', 'desc']).default('desc'),
    level: z.enum(LEVELS).optional(),
    q: z.string().trim().max(200).optional(),
    status: z.enum(['active', 'ignored', 'all']).default('active'),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const rangeQuery = z.object({ range: z.enum(RANGE_NAMES).default('6h') }).strict();

export const eventsQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().max(200).optional(),
  })
  .strict();
