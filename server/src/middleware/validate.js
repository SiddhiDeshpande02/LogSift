import { AppError } from '../lib/AppError.js';

/**
 * Convert Zod issues into the API's field-level error details.
 * @param {import('zod').ZodError} error
 * @param {string} location "body" | "query" | "params"
 * @returns {{ location: string, field: string, message: string }[]}
 */
export function toFieldErrors(error, location) {
  return error.issues.map((issue) => ({
    location,
    field: issue.path.join('.') || location,
    message: issue.message,
  }));
}

/**
 * Validate and normalise request parts with Zod schemas. Parsed values replace the raw ones,
 * so controllers only ever see clean, typed input. All failing fields are reported at once.
 * @param {{ body?: import('zod').ZodType, query?: import('zod').ZodType,
 *   params?: import('zod').ZodType }} schemas
 * @returns {import('express').RequestHandler}
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const details = [];
    for (const location of ['params', 'query', 'body']) {
      const schema = schemas[location];
      if (!schema) continue;
      const result = schema.safeParse(req[location] ?? {});
      if (result.success) req[location] = result.data;
      else details.push(...toFieldErrors(result.error, location));
    }
    next(details.length ? AppError.badRequest('Request validation failed', details) : undefined);
  };
}
