import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { connectDb } from '../../src/config/db.js';
import { closeTestDb, connectTestDb } from '../helpers/db.js';

const app = createApp();

describe('before the database is connected', () => {
  it('GET /ready returns 503 with mongo down', async () => {
    const res = await request(app).get('/ready').expect(503);
    expect(res.body).toEqual({ status: 'not_ready', checks: { mongo: 'down' } });
  });

  it('GET /health still returns 200 (liveness does not depend on the DB)', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });
});

describe('with the database connected', () => {
  beforeAll(connectTestDb);
  afterAll(closeTestDb);

  it('GET /ready returns 200 when MongoDB answers a ping', async () => {
    const res = await request(app).get('/ready').expect(200);
    expect(res.body).toEqual({ status: 'ready', checks: { mongo: 'up' } });
  });

  it('GET /ready returns 503 after the database goes away, and recovers', async () => {
    await mongoose.disconnect();
    await request(app).get('/ready').expect(503);
    await connectDb(process.env.MONGO_URI);
    await request(app).get('/ready').expect(200);
  });
});

describe('cross-cutting middleware', () => {
  it('generates a request id and returns it in X-Request-Id', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reuses a well-formed incoming request id and replaces a malformed one', async () => {
    const reused = await request(app).get('/health').set('X-Request-Id', 'abc-123');
    expect(reused.headers['x-request-id']).toBe('abc-123');
    const replaced = await request(app).get('/health').set('X-Request-Id', 'bad id <script>');
    expect(replaced.headers['x-request-id']).not.toBe('bad id <script>');
  });

  it('returns the standard error shape for an unknown route', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body).toEqual({
      error: { code: 'ROUTE_NOT_FOUND', message: 'No route for GET /api/nope', details: null },
    });
  });

  it('rejects malformed JSON with 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
