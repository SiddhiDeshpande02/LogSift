import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const serverDir = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Start `node src/server.js` with exactly the given environment (no .env, no inherited
 * NODE_OPTIONS) and collect its exit code and output.
 */
function runServer(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['src/server.js'], {
      cwd: serverDir,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('exit', (code) => resolve({ code, stdout, stderr }));
  });
}

describe('server startup', () => {
  it('exits with code 1 and a clear message when the environment is invalid', async () => {
    const { code, stderr } = await runServer({ JWT_SECRET: 'too-short', PORT: 'not-a-port' });
    expect(code).toBe(1);
    expect(stderr).toContain('Invalid environment configuration:');
    expect(stderr).toContain('MONGO_URI: MONGO_URI is required');
    expect(stderr).toContain('JWT_SECRET: must be at least 32 characters');
    expect(stderr).toContain('PORT:');
    expect(stderr).toContain('See .env.example');
    expect(stderr).not.toMatch(/at .*\.js:\d+/); // no stack trace
  });

  it('exits with code 1 and says so when MongoDB is unreachable', async () => {
    const { code, stdout } = await runServer({
      MONGO_URI: 'mongodb://127.0.0.1:1/logsift_unreachable',
      JWT_SECRET: 'x'.repeat(32),
      LOG_LEVEL: 'fatal',
    });
    expect(code).toBe(1);
    expect(stdout).toContain('could not connect to MongoDB');
  });
});
