import request from 'supertest';

let counter = 0;

/** @param {string} token */
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

/**
 * Register a fresh user through the API.
 * @returns {Promise<{ token: string, user: object, email: string, password: string }>}
 */
export async function registerUser(app, overrides = {}) {
  counter += 1;
  const body = {
    email: `user${counter}@example.com`,
    password: 'correct-horse-battery',
    name: `User ${counter}`,
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body).expect(201);
  return { token: res.body.token, user: res.body.user, email: body.email, password: body.password };
}

/**
 * Create a project through the API.
 * @returns {Promise<{ project: object, apiKey: string }>}
 */
export async function createProject(app, token, name = 'checkout-service') {
  const res = await request(app)
    .post('/api/projects')
    .set(bearer(token))
    .send({ name })
    .expect(201);
  return res.body;
}
