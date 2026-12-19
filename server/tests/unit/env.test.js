import { EnvValidationError, parseEnv } from '../../src/config/env.js';

const valid = {
  MONGO_URI: 'mongodb://127.0.0.1:27017/logsift',
  JWT_SECRET: 'x'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults for optional variables', () => {
    const config = parseEnv(valid);
    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 4000,
      jwtExpiresIn: '1h',
      bcryptRounds: 10,
      corsOrigins: ['http://localhost:5173'],
      logLevel: 'info',
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('coerces numbers and splits CORS origins', () => {
    const config = parseEnv({
      ...valid,
      PORT: '8080',
      CORS_ORIGIN: 'http://a.test, http://b.test',
    });
    expect(config.port).toBe(8080);
    expect(config.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
  });

  it('reports every invalid variable in one clear message', () => {
    let error;
    try {
      parseEnv({ PORT: 'abc', JWT_SECRET: 'short', NODE_ENV: 'staging' });
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(EnvValidationError);
    expect(error.message).toMatch(/^Invalid environment configuration:/);
    const variables = error.problems.map((p) => p.variable).sort();
    expect(variables).toEqual(['JWT_SECRET', 'MONGO_URI', 'NODE_ENV', 'PORT']);
    expect(error.message).toContain('JWT_SECRET: must be at least 32 characters');
    expect(error.message).toContain('MONGO_URI: MONGO_URI is required');
  });

  it('treats empty strings as missing', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: '' })).toThrow(/JWT_SECRET is required/);
  });

  it('rejects a non-mongodb URI', () => {
    expect(() => parseEnv({ ...valid, MONGO_URI: 'http://localhost' })).toThrow(
      /must start with mongodb:\/\//,
    );
  });
});
