import { readFileSync } from 'node:fs';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, registerUser } from '../helpers/factories.js';

const app = createApp();
const sample = readFileSync(new URL('../fixtures/sample.log', import.meta.url), 'utf8')
  .split('\n')
  .filter(Boolean);

let token;
beforeAll(async () => {
  await connectTestDb();
  ({ token } = await registerUser(app));
});
afterAll(async () => {
  await clearTestDb();
  await closeTestDb();
});

const preview = (body) => request(app).post('/api/mine/preview').set(bearer(token)).send(body);

describe('POST /api/mine/preview', () => {
  it('mines the fixture into 12 templates and assigns every line', async () => {
    const res = await preview({ lines: sample }).expect(200);
    expect(res.body.stats).toEqual({
      lines: 200,
      templates: 12,
      compressionRatio: Number((200 / 12).toFixed(1)),
    });
    expect(res.body.assignments).toHaveLength(200);
    const counts = res.body.templates.map((t) => t.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(res.body.templates.reduce((sum, t) => sum + t.count, 0)).toBe(200);
  });

  it('returns the template, level counts and a sample line', async () => {
    const res = await preview({
      lines: ['ERROR user 1 failed login', 'WARN user 2 failed login', 'ERROR user 3 failed login'],
    }).expect(200);
    expect(res.body.templates).toEqual([
      {
        clusterId: expect.any(String),
        template: 'user <NUM> failed login',
        count: 3,
        levels: { error: 2, warn: 1 },
        sample: 'ERROR user 1 failed login',
      },
    ]);
  });

  it('assigns null to blank lines', async () => {
    const res = await preview({ lines: ['hello world', '   '] }).expect(200);
    expect(res.body.assignments[1]).toBeNull();
    expect(res.body.stats.lines).toBe(1);
  });

  it('honours per-request settings', async () => {
    const lines = ['tenant acme ready', 'tenant globex ready'];
    const masked = await preview({
      lines,
      settings: { maskRules: [{ name: 't', pattern: '^(acme|globex)$', replacement: '<T>' }] },
    }).expect(200);
    expect(masked.body.templates[0].template).toBe('tenant <T> ready');
    const strict = await preview({ lines, settings: { similarity: 1 } }).expect(200);
    expect(strict.body.stats.templates).toBe(2);
  });

  it('truncates very long lines instead of failing', async () => {
    const res = await preview({ lines: [`x${'y'.repeat(20_000)}`] }).expect(200);
    expect(res.body.templates[0].template.length).toBe(10_000);
  });

  it('rejects more than 2,000 lines and empty input with 400', async () => {
    const tooMany = await preview({ lines: Array(2001).fill('a') }).expect(400);
    expect(tooMany.body.error.details[0].field).toBe('lines');
    await preview({ lines: [] }).expect(400);
  });

  it('requires authentication', async () => {
    await request(app)
      .post('/api/mine/preview')
      .send({ lines: ['a'] })
      .expect(401);
  });
});
