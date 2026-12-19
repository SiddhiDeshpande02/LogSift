import { z } from 'zod';
import { MAX_PREVIEW_LINES, truncateLine } from '../../lib/limits.js';
import { settings } from '../projects/projects.schemas.js';

export const previewBody = z
  .object({
    lines: z
      .array(z.string().transform(truncateLine))
      .min(1, 'Provide at least one line')
      .max(MAX_PREVIEW_LINES, `At most ${MAX_PREVIEW_LINES} lines per preview`),
    settings: settings
      .pick({ similarity: true, depth: true, maxChildren: true, maskRules: true })
      .optional(),
  })
  .strict();
