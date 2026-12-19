import { z } from 'zod';

const STATUSES = ['open', 'acknowledged', 'resolved'];

export const listAnomaliesQuery = z
  .object({
    status: z.enum(STATUSES).optional(),
    type: z.enum(['new_template', 'spike']).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const updateAnomalyBody = z.object({ status: z.enum(STATUSES) }).strict();
