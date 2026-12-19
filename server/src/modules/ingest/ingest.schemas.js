import { z } from 'zod';

export const batchIdSchema = z
  .string()
  .regex(/^[\w.:-]{1,100}$/, 'batchId must be 1-100 chars of letters, digits, _ . : -');

export const ingestBody = z
  .object({
    batchId: batchIdSchema.optional(),
    source: z.string().trim().min(1).max(100).optional(),
    lines: z.array(z.string(), { error: 'lines must be an array of strings' }).min(1),
  })
  .strict();
