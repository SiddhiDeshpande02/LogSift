import { z } from 'zod';

const name = z
  .string({ error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(100, 'Name must be at most 100 characters');

/** A custom regex must compile; otherwise the mining engine would crash at ingest time. */
const regexSource = z
  .string()
  .min(1)
  .max(500)
  .refine((source) => {
    try {
      new RegExp(source, 'g');
      return true;
    } catch {
      return false;
    }
  }, 'Pattern is not a valid regular expression');

const maskRule = z
  .object({
    name: z.string().trim().min(1).max(50),
    pattern: regexSource,
    // No whitespace: a replacement must not split a token (see core/mask.js).
    replacement: z
      .string()
      .min(1)
      .max(50)
      .regex(/^\S+$/, 'Replacement must not contain whitespace'),
  })
  .strict();

// Ranges are guard rails, not tuning advice: see docs/DECISIONS.md D-016.
export const settings = z
  .object({
    similarity: z.number().min(0.1).max(1),
    depth: z.number().int().min(3).max(8),
    maxChildren: z.number().int().min(10).max(1000),
    retentionDays: z.number().int().min(1).max(90),
    redactPII: z.boolean(),
    maskRules: z.array(maskRule).max(20),
  })
  .partial()
  .strict();

export const createProjectBody = z.object({ name, settings: settings.optional() }).strict();

export const updateProjectBody = z
  .object({ name: name.optional(), settings: settings.optional() })
  .strict()
  .refine((body) => body.name !== undefined || body.settings !== undefined, {
    message: 'Provide at least one of: name, settings',
  });
