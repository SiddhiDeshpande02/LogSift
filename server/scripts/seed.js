/**
 * Seed a demo account, a fresh demo project and realistic logs.
 *   npm run dev                      (in another terminal: the API must be running)
 *   npm run seed                     (20,000 lines)
 *   npm run seed -- --lines 100000   (bigger run; elapsed time is printed)
 *
 * Logs are sent through the real ingest API, not written to MongoDB directly: the API keeps
 * each project's template tree in memory, so bypassing it would create duplicate templates.
 *
 * What the data contains (spread over the last 2 hours):
 *   - 15 steady patterns with realistic weights;
 *   - a burst of "payment gateway timeout" in the last few minutes (→ spike anomaly);
 *   - a pattern that only starts 15 minutes ago (→ new-pattern anomaly).
 */
import { EnvValidationError, getConfig } from '../src/config/env.js';

const DEMO = { email: 'demo@logsift.local', password: 'demo-password', name: 'Demo User' };
const DEMO_PROJECT = 'demo-service';
const BATCH_SIZE = 2000;
const MINUTE = 60_000;

const int = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const ip = () => `10.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`;
const hex = (n) => Array.from({ length: n }, () => int(0, 15).toString(16)).join('');
const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
const email = () => `${['ada', 'bob', 'chen', 'dara', 'eli'][int(0, 4)]}${int(1, 99)}@example.com`;
const money = () => (int(500, 50000) / 100).toFixed(2);

/** [level, weight, message factory] */
const PATTERNS = [
  ['INFO', 30, () => `GET /api/products/${int(1, 5000)} 200 ${int(3, 120)}ms`],
  ['INFO', 12, () => `POST /api/cart/items 201 ${int(10, 300)}ms`],
  ['INFO', 10, () => `user ${int(1, 90000)} logged in from ${ip()}`],
  ['INFO', 5, () => `user ${int(1, 90000)} logged out`],
  ['DEBUG', 15, () => `cache hit for key product:${int(1, 5000)}`],
  ['DEBUG', 6, () => `cache miss for key product:${int(1, 5000)}`],
  ['WARN', 4, () => `slow query on table orders took ${int(800, 4000)}ms`],
  ['INFO', 6, () => `order ${int(10000, 99999)} placed by customer ${email()} total ${money()}`],
  ['INFO', 5, () => `payment ${uuid()} authorized for ${money()} USD`],
  [
    'ERROR',
    1,
    () => `payment gateway timeout after ${int(5000, 30000)}ms for order ${int(10000, 99999)}`,
  ],
  ['WARN', 2, () => `retrying request to inventory-service attempt ${int(1, 3)} of 3`],
  ['INFO', 2, () => `background job sync-inventory finished in ${int(200, 9000)}ms`],
  ['ERROR', 1, () => `failed to send email to ${email()}: SMTP 421 service not available`],
  ['WARN', 1, () => `rate limit exceeded for api key ${hex(12)}`],
  ['INFO', 3, () => `health check passed in ${int(1, 15)}ms`],
];
const BURST = PATTERNS[9];
const LATE = [
  'ERROR',
  0,
  () => `cache eviction storm: dropped ${int(100, 9000)} keys from shard ${int(1, 8)}`,
];
const TOTAL_WEIGHT = PATTERNS.reduce((sum, [, w]) => sum + w, 0);

function pickPattern() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const pattern of PATTERNS) {
    r -= pattern[1];
    if (r < 0) return pattern;
  }
  return PATTERNS[0];
}

const line = ([level, , make], ts) => ({
  ts,
  text: `${new Date(ts).toISOString()} ${level} ${make()}`,
});

/** Build the whole data set, sorted by time. */
function generate(total, now) {
  const start = now - 120 * MINUTE;
  const lines = Array.from({ length: total }, () =>
    line(pickPattern(), start + Math.random() * 118 * MINUTE),
  );
  const burstSize = Math.max(120, Math.round(total * 0.01));
  for (let i = 0; i < burstSize; i += 1)
    lines.push(line(BURST, now - 4 * MINUTE + Math.random() * 3 * MINUTE));
  for (let i = 0; i < 40; i += 1)
    lines.push(line(LATE, now - 15 * MINUTE + Math.random() * 14 * MINUTE));
  return lines.sort((a, b) => a.ts - b.ts).map((l) => l.text);
}

function parseArgs(argv) {
  const get = (name, fallback) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : fallback;
  };
  const total = Number(get('lines', 20000));
  if (!Number.isInteger(total) || total < 1000 || total > 1_000_000) {
    throw new Error('--lines must be an integer between 1000 and 1000000');
  }
  return { total, api: get('api', `http://localhost:${getConfig().port}`) };
}

/** Create (or reuse) the demo user and recreate the demo project with a fresh key. */
async function prepareAccount(config) {
  const { connectDb, disconnectDb } = await import('../src/config/db.js');
  const auth = await import('../src/modules/auth/auth.service.js');
  const projects = await import('../src/modules/projects/projects.service.js');
  const { User } = await import('../src/modules/auth/user.model.js');
  const { Project } = await import('../src/modules/projects/project.model.js');

  await connectDb(config.mongoUri);
  const existingUser = await User.findOne({ email: DEMO.email }).lean();
  const { user } = existingUser ? await auth.login(DEMO) : await auth.register(DEMO);
  const old = await Project.findOne({ ownerId: user.id, name: DEMO_PROJECT }).lean();
  if (old) await projects.deleteProject(user.id, String(old._id));
  const created = await projects.createProject(user.id, { name: DEMO_PROJECT });
  await disconnectDb();
  return created;
}

async function sendAll(api, apiKey, lines) {
  const runId = Date.now().toString(36);
  for (let i = 0; i < lines.length; i += BATCH_SIZE) {
    const res = await fetch(`${api}/api/v1/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      body: JSON.stringify({
        batchId: `seed-${runId}-${i / BATCH_SIZE}`,
        source: 'seed',
        lines: lines.slice(i, i + BATCH_SIZE),
      }),
    });
    if (!res.ok) throw new Error(`ingest failed (${res.status}): ${await res.text()}`);
    process.stdout.write(`\r  sent ${Math.min(i + BATCH_SIZE, lines.length)} / ${lines.length}`);
  }
  process.stdout.write('\n');
}

async function main() {
  const config = getConfig();
  if (config.nodeEnv === 'production') throw new Error('Refusing to seed in production');
  const { total, api } = parseArgs(process.argv.slice(2));
  const ready = await fetch(`${api}/ready`).catch(() => null);
  if (!ready?.ok) throw new Error(`API not reachable at ${api}. Start it first: npm run dev`);

  const { project, apiKey } = await prepareAccount(config);
  const lines = generate(total, Date.now());
  const started = performance.now();
  await sendAll(api, apiKey, lines);
  const seconds = (performance.now() - started) / 1000;

  process.stdout.write(
    [
      `Seeded ${lines.length} lines in ${seconds.toFixed(1)} s (${Math.round(lines.length / seconds)} lines/s).`,
      `  login:    ${DEMO.email} / ${DEMO.password}`,
      `  project:  ${project.name} (${project.id})`,
      `  API key:  ${apiKey}`,
      '  The spike job runs every minute: the burst anomaly appears within ~60 s.',
      '',
    ].join('\n'),
  );
}

main().catch((err) => {
  const message = err instanceof EnvValidationError ? err.message : `Seed failed: ${err.message}`;
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
