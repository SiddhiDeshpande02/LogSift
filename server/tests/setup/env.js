/**
 * Runs before every test file. Tests never read .env: they always use a test secret, silent
 * logs, cheap bcrypt, and a database of their own, so they cannot touch development data.
 * Each Jest worker gets its own database (logsift_test_1, logsift_test_2, ...) so files can
 * run in parallel.
 */
const base = new URL(process.env.MONGO_URI_TEST ?? 'mongodb://127.0.0.1:27017/logsift_test');
base.pathname = `${base.pathname}_${process.env.JEST_WORKER_ID ?? '1'}`;

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = base.toString();
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_ROUNDS = '4';
process.env.LOG_LEVEL = 'silent';
