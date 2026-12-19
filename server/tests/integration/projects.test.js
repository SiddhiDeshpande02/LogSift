import request from 'supertest';
import { createApp } from '../../src/app.js';
import { hashApiKey } from '../../src/modules/projects/apiKey.js';
import { Project } from '../../src/modules/projects/project.model.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, createProject, registerUser } from '../helpers/factories.js';

const app = createApp();

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/projects', () => {
  it('creates a project with default settings and returns the key once', async () => {
    const { token } = await registerUser(app);
    const { project, apiKey } = await createProject(app, token, 'payments');
    expect(apiKey).toMatch(/^lsk_[A-Za-z0-9_-]{43}$/);
    expect(project).toMatchObject({
      name: 'payments',
      apiKeyPrefix: apiKey.slice(0, 8),
      settings: {
        similarity: 0.5,
        depth: 4,
        maxChildren: 100,
        retentionDays: 7,
        redactPII: true,
        maskRules: [],
      },
    });
    expect(project).not.toHaveProperty('apiKeyHash');
  });

  it('stores only the SHA-256 hash and prefix, never the plaintext key', async () => {
    const { token } = await registerUser(app);
    const { project, apiKey } = await createProject(app, token);
    const stored = await Project.findById(project.id).lean();
    expect(stored.apiKeyHash).toBe(hashApiKey(apiKey));
    expect(stored.apiKeyPrefix).toBe(apiKey.slice(0, 8));
    expect(JSON.stringify(stored)).not.toContain(apiKey);
  });

  it('returns field-level 400 errors', async () => {
    const { token } = await registerUser(app);
    const res = await request(app)
      .post('/api/projects')
      .set(bearer(token))
      .send({ name: '', settings: { similarity: 5 }, extra: true })
      .expect(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'settings.similarity']));
    expect(res.body.error.details.some((d) => /extra/.test(d.message))).toBe(true);
  });

  it('requires authentication', async () => {
    await request(app).post('/api/projects').send({ name: 'x' }).expect(401);
  });
});

describe('reading projects never returns the key again', () => {
  it('GET list and GET by id expose only the prefix', async () => {
    const { token } = await registerUser(app);
    const { project, apiKey } = await createProject(app, token);
    const list = await request(app).get('/api/projects').set(bearer(token)).expect(200);
    const one = await request(app)
      .get(`/api/projects/${project.id}`)
      .set(bearer(token))
      .expect(200);
    expect(list.body.projects).toHaveLength(1);
    for (const body of [list.body, one.body]) {
      expect(JSON.stringify(body)).not.toContain(apiKey);
      expect(JSON.stringify(body)).not.toContain('apiKeyHash');
    }
    expect(one.body.project.apiKeyPrefix).toBe(apiKey.slice(0, 8));
  });

  it("lists only the caller's own projects", async () => {
    const alice = await registerUser(app);
    const bob = await registerUser(app);
    await createProject(app, alice.token, 'alice-1');
    await createProject(app, bob.token, 'bob-1');
    const res = await request(app).get('/api/projects').set(bearer(alice.token)).expect(200);
    expect(res.body.projects.map((p) => p.name)).toEqual(['alice-1']);
  });
});

describe("another user's project is invisible (404, not 403)", () => {
  it.each([
    ['get', (id) => `/api/projects/${id}`, undefined],
    ['patch', (id) => `/api/projects/${id}`, { name: 'hijacked' }],
    ['delete', (id) => `/api/projects/${id}`, undefined],
    ['post', (id) => `/api/projects/${id}/rotate-key`, undefined],
  ])('%s returns 404', async (method, path, body) => {
    const alice = await registerUser(app);
    const mallory = await registerUser(app);
    const { project } = await createProject(app, alice.token);
    const res = await request(app)[method](path(project.id)).set(bearer(mallory.token)).send(body);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    const stored = await Project.findById(project.id).lean();
    expect(stored.name).toBe(project.name);
  });

  it('returns the same 404 for a malformed id', async () => {
    const { token } = await registerUser(app);
    const res = await request(app).get('/api/projects/not-an-id').set(bearer(token)).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/projects/:id', () => {
  it('updates the name and merges partial settings', async () => {
    const { token } = await registerUser(app);
    const { project } = await createProject(app, token);
    const res = await request(app)
      .patch(`/api/projects/${project.id}`)
      .set(bearer(token))
      .send({ name: 'renamed', settings: { similarity: 0.7 } })
      .expect(200);
    expect(res.body.project.name).toBe('renamed');
    expect(res.body.project.settings).toMatchObject({
      similarity: 0.7,
      depth: 4,
      retentionDays: 7,
    });
  });

  it('accepts valid custom mask rules and rejects an invalid regex', async () => {
    const { token } = await registerUser(app);
    const { project } = await createProject(app, token);
    const rule = { name: 'order', pattern: 'ORD-\\d+', replacement: '<ORDER>' };
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set(bearer(token))
      .send({ settings: { maskRules: [rule] } })
      .expect(200);
    const res = await request(app)
      .patch(`/api/projects/${project.id}`)
      .set(bearer(token))
      .send({ settings: { maskRules: [{ ...rule, pattern: '([unclosed' }] } })
      .expect(400);
    expect(res.body.error.details[0]).toMatchObject({
      field: 'settings.maskRules.0.pattern',
      message: 'Pattern is not a valid regular expression',
    });
  });

  it('rejects an empty update', async () => {
    const { token } = await registerUser(app);
    const { project } = await createProject(app, token);
    await request(app).patch(`/api/projects/${project.id}`).set(bearer(token)).send({}).expect(400);
  });
});

describe('DELETE /api/projects/:id', () => {
  it('deletes the project, after which it is 404', async () => {
    const { token } = await registerUser(app);
    const { project } = await createProject(app, token);
    await request(app).delete(`/api/projects/${project.id}`).set(bearer(token)).expect(204);
    await request(app).get(`/api/projects/${project.id}`).set(bearer(token)).expect(404);
  });
});

describe('POST /api/projects/:id/rotate-key', () => {
  it('returns a new key, updates the prefix and replaces the stored hash', async () => {
    const { token } = await registerUser(app);
    const { project, apiKey: oldKey } = await createProject(app, token);
    const res = await request(app)
      .post(`/api/projects/${project.id}/rotate-key`)
      .set(bearer(token))
      .expect(200);
    const newKey = res.body.apiKey;
    expect(newKey).not.toBe(oldKey);
    expect(res.body.project.apiKeyPrefix).toBe(newKey.slice(0, 8));
    const stored = await Project.findById(project.id).lean();
    expect(stored.apiKeyHash).toBe(hashApiKey(newKey));
  });
});
