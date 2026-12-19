import express from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { requireApiKey } from '../../src/middleware/requireApiKey.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, createProject, registerUser } from '../helpers/factories.js';

const app = createApp();

/**
 * The ingest routes that use requireApiKey arrive in Phase 3, so the middleware is tested
 * on a tiny probe app that just reports which project the key resolved to.
 */
const probe = express();
probe.get('/probe', requireApiKey, (req, res) => res.json({ projectId: String(req.project._id) }));
probe.use(errorHandler);

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

async function setup() {
  const { token } = await registerUser(app);
  const { project, apiKey } = await createProject(app, token);
  return { token, project, apiKey };
}

describe('requireApiKey', () => {
  it('resolves the project that owns the key', async () => {
    const { project, apiKey } = await setup();
    const res = await request(probe).get('/probe').set('X-API-Key', apiKey).expect(200);
    expect(res.body.projectId).toBe(project.id);
  });

  it('returns 401 MISSING_API_KEY without the header', async () => {
    const res = await request(probe).get('/probe').expect(401);
    expect(res.body.error.code).toBe('MISSING_API_KEY');
  });

  it.each([
    ['malformed', 'not-a-key'],
    ['well-formed but unknown', `lsk_${'A'.repeat(43)}`],
  ])('returns 401 INVALID_API_KEY for a %s key', async (_label, key) => {
    const res = await request(probe).get('/probe').set('X-API-Key', key).expect(401);
    expect(res.body.error.code).toBe('INVALID_API_KEY');
  });

  it('a rotated key stops working immediately and the new key works', async () => {
    const { token, project, apiKey: oldKey } = await setup();
    const rotated = await request(app)
      .post(`/api/projects/${project.id}/rotate-key`)
      .set(bearer(token))
      .expect(200);
    await request(probe).get('/probe').set('X-API-Key', oldKey).expect(401);
    await request(probe).get('/probe').set('X-API-Key', rotated.body.apiKey).expect(200);
  });

  it('the key of a deleted project stops working', async () => {
    const { token, project, apiKey } = await setup();
    await request(app).delete(`/api/projects/${project.id}`).set(bearer(token)).expect(204);
    await request(probe).get('/probe').set('X-API-Key', apiKey).expect(401);
  });
});
