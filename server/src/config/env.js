import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGO_URI: z
    .string({ error: 'MONGO_URI is required' })
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET is required' })
    .min(32, 'must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

/**
 * Error thrown when the environment is invalid. Its message lists every bad variable,
 * so the server can print it and exit without a stack trace.
 */
export class EnvValidationError extends Error {
  /** @param {{ variable: string, message: string }[]} problems */
  constructor(problems) {
    const lines = problems.map((p) => `  - ${p.variable}: ${p.message}`);
    super(`Invalid environment configuration:\n${lines.join('\n')}`);
    this.name = 'EnvValidationError';
    this.problems = problems;
  }
}

/**
 * Validate raw environment variables and return a frozen, typed config object.
 * Empty strings are treated as missing so `JWT_SECRET=` in a .env file fails clearly.
 * @param {Record<string, string | undefined>} source usually process.env
 * @returns {Readonly<{nodeEnv: string, port: number, mongoUri: string, jwtSecret: string,
 *   jwtExpiresIn: string, bcryptRounds: number, corsOrigins: string[], logLevel: string}>}
 * @throws {EnvValidationError}
 */
export function parseEnv(source) {
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => ({
        variable: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  const env = result.data;
  return Object.freeze({
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    mongoUri: env.MONGO_URI,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    bcryptRounds: env.BCRYPT_ROUNDS,
    corsOrigins: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    logLevel: env.LOG_LEVEL,
  });
}

let cached;

/**
 * Lazily parse process.env once and reuse the result everywhere.
 * server.js calls this first, so an invalid environment fails before anything else runs.
 * @returns {ReturnType<typeof parseEnv>}
 */
export function getConfig() {
  if (!cached) cached = parseEnv(process.env);
  return cached;
}
