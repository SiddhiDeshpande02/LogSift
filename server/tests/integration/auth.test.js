import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/modules/auth/user.model.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, registerUser } from '../helpers/factories.js';

const app = createApp();

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe('POST /api/auth/register', () => {
  it('creates a user and returns a token without any password data', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: '  Ada@Example.COM ', password: 'correct-horse-battery', name: 'Ada' })
      .expect(201);
    expect(res.body.user).toMatchObject({ email: 'ada@example.com', name: 'Ada' });
    expect(res.body.token).toEqual(expect.any(String));
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('stores a bcrypt hash, never the plaintext password', async () => {
    await registerUser(app, { email: 'hash@example.com', password: 'plain-text-secret' });
    const stored = await User.findOne({ email: 'hash@example.com' }).lean();
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(JSON.stringify(stored)).not.toContain('plain-text-secret');
  });

  it('returns 409 for a duplicate email, case-insensitively', async () => {
    await registerUser(app, { email: 'dup@example.com' });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'DUP@example.com', password: 'another-password', name: 'Dup' })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns 400 with one entry per invalid field', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field).sort();
    expect(fields).toEqual(['email', 'name', 'password']);
    expect(res.body.error.details[0]).toEqual({
      location: 'body',
      field: expect.any(String),
      message: expect.any(String),
    });
  });
});

describe('POST /api/auth/login', () => {
  it('returns a token for valid credentials', async () => {
    const { email, password } = await registerUser(app);
    const res = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    expect(res.body.user.email).toBe(email);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('returns the same generic 401 for a wrong password and an unknown email', async () => {
    const { email } = await registerUser(app);
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'wrong-password' })
      .expect(401);
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong-password' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error).toEqual({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
      details: null,
    });
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/auth/login').send({}).expect(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['email', 'password']);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { token, user } = await registerUser(app);
    const res = await request(app).get('/api/auth/me').set(bearer(token)).expect(200);
    expect(res.body.user).toEqual(user);
  });

  it('issues tokens that expire after 1 hour', async () => {
    const { token } = await registerUser(app);
    const { iat, exp } = jwt.decode(token);
    expect(exp - iat).toBe(3600);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a tampered or foreign-signed token', async () => {
    const forged = jwt.sign({}, 'some-other-secret-of-sufficient-length!!', { subject: 'x' });
    const res = await request(app).get('/api/auth/me').set(bearer(forged)).expect(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('returns 401 TOKEN_EXPIRED for an expired token', async () => {
    const { user } = await registerUser(app);
    const expired = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET, {
      subject: user.id,
    });
    const res = await request(app).get('/api/auth/me').set(bearer(expired)).expect(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const { user } = await registerUser(app);
    const unsigned = jwt.sign({}, null, { subject: user.id, algorithm: 'none' });
    await request(app).get('/api/auth/me').set(bearer(unsigned)).expect(401);
  });

  it('returns 401 if the user behind a valid token no longer exists', async () => {
    const { token } = await registerUser(app);
    await User.deleteMany({});
    await request(app).get('/api/auth/me').set(bearer(token)).expect(401);
  });
});
