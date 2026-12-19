import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getConfig } from '../../config/env.js';
import { AppError } from '../../lib/AppError.js';
import { User, toPublicUser } from './user.model.js';

const INVALID_CREDENTIALS = 'Invalid email or password';
let dummyHashPromise;

/**
 * A real bcrypt hash to compare against when the email does not exist, so "unknown email"
 * and "wrong password" take the same time and cannot be told apart.
 */
function dummyHash() {
  dummyHashPromise ??= bcrypt.hash('logsift-timing-equaliser', getConfig().bcryptRounds);
  return dummyHashPromise;
}

/**
 * Sign a JWT whose subject is the user id.
 * @param {string} userId
 * @returns {string}
 */
export function signToken(userId) {
  const { jwtSecret, jwtExpiresIn } = getConfig();
  return jwt.sign({}, jwtSecret, { subject: userId, expiresIn: jwtExpiresIn, algorithm: 'HS256' });
}

/**
 * Verify a JWT and return the user id. Only HS256 is accepted (blocks "alg: none" tricks).
 * @param {string} token
 * @returns {string} user id
 * @throws {AppError} 401 TOKEN_EXPIRED or INVALID_TOKEN
 */
export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, getConfig().jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string') throw new Error('missing subject');
    return payload.sub;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized('TOKEN_EXPIRED', 'Token has expired');
    }
    throw AppError.unauthorized('INVALID_TOKEN', 'Invalid token');
  }
}

/**
 * Create an account and return the public user plus a token.
 * @param {{ email: string, password: string, name: string }} input already validated
 * @throws {AppError} 409 EMAIL_TAKEN
 */
export async function register({ email, password, name }) {
  if (await User.exists({ email })) {
    throw AppError.conflict('EMAIL_TAKEN', 'An account with this email already exists');
  }
  const passwordHash = await bcrypt.hash(password, getConfig().bcryptRounds);
  const user = await User.create({ email, passwordHash, name });
  return { user: toPublicUser(user), token: signToken(String(user._id)) };
}

/**
 * Check credentials. Unknown email and wrong password give the same generic 401.
 * @param {{ email: string, password: string }} input already validated
 * @throws {AppError} 401 INVALID_CREDENTIALS
 */
export async function login({ email, password }) {
  const user = await User.findOne({ email }).lean();
  const ok = await bcrypt.compare(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !ok) throw AppError.unauthorized('INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  return { user: toPublicUser(user), token: signToken(String(user._id)) };
}

/**
 * @param {string} userId
 * @throws {AppError} 401 if the user behind a valid token no longer exists
 */
export async function getCurrentUser(userId) {
  const user = await User.findById(userId).lean();
  if (!user) throw AppError.unauthorized('INVALID_TOKEN', 'Invalid token');
  return toPublicUser(user);
}
