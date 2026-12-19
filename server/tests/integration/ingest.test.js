import request from 'supertest';
import { createApp } from '../../src/app.js';
import { LogEvent } from '../../src/modules/events/logEvent.model.js';
import { IngestBatch } from '../../src/modules/ingest/ingestBatch.model.js';
import {
  cachedMinerCount,
  clearMinerCache,
  evictIdleMiners,
} from '../../src/modules/ingest/minerRegistry.js';
import { Project } from '../../src/modules/projects/project.model.js';
import { Template } from '../../src/modules/templates/template.model.js';
import { TemplateBucket } from '../../src/modules/templates/templateBucket.model.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, createProject, registerUser } from '../helpers/factories.js';

const app = createApp();

beforeAll(connectTestDb);
afterEach(async () => {
  clearMinerCache();
  await clearTestDb();
});
afterAll(closeTestDb);

const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

/** 3 patterns: 3 + 2 + 1 lines. */
const threePatterns = () => [
  `${iso(3)} INFO user 1 logged in from 10.0.0.1`,
  `${iso(3)} INFO user 22 logged in from 10.0.0.2`,
  `${iso(2)} INFO user 333 logged in from 10.0.0.3`,
  `${iso(2)} ERROR payment failed for ada@example.com code=51`,
  `${iso(1)} WARN payment failed for bob@example.com code=52`,
  `${iso(1)} INFO server started on port 8080`,
];

async function setup(name = 'svc') {
  const { token } = await registerUser(app);
  const { project, apiKey } = await createProject(app, token, name);
  return { token, project, apiKey };
}

const send = (apiKey, body) =>
  request(app).post('/api/v1/ingest').set('X-API-Key', apiKey).send(body);

const templatesOf = async (projectId) =>
  (await Template.find({ projectId }).lean())
    .map((t) => ({ text: t.text, count: t.count }))
    .sort((a, b) => a.text.localeCompare(b.text));

describe('POST /api/v1/ingest', () => {
  it('turns three patterns into three templates with correct counts', async () => {
    const { project, apiKey } = await setup();
    const res = await send(apiKey, { lines: threePatterns() }).expect(200);
    expect(res.body).toMatchObject({
      accepted: 6,
      skipped: 0,
      templates: 3,
      newTemplates: 3,
      duplicate: false,
    });
    expect(await templatesOf(project.id)).toEqual([
      { text: 'payment failed for <EMAIL> code=<NUM>', count: 2 },
      { text: 'server started on port <NUM>', count: 1 },
      { text: 'user <NUM> logged in from <IP>', count: 3 },
    ]);
    const payment = await Template.findOne({ projectId: project.id, text: /^payment/ }).lean();
    expect(payment.levelCounts).toEqual({ error: 1, warn: 1 });
    expect(payment.samples).toHaveLength(2);
  });

  it('stores redacted events with retention-based expiry, buckets and project stats', async () => {
    const { project, apiKey } = await setup();
    await send(apiKey, { lines: threePatterns(), source: 'api-1' }).expect(200);
    const events = await LogEvent.find({ projectId: project.id }).lean();
    expect(events).toHaveLength(6);
    const payment = events.find((e) => e.raw.includes('ERROR payment'));
    expect(payment.raw).toContain('<EMAIL>');
    expect(payment.raw).not.toContain('example.com');
    expect(payment).toMatchObject({ level: 'error', offset: 2, source: 'api-1' });
    expect(payment.expireAt - payment.ts).toBe(7 * 24 * 60 * 60 * 1000);
    const buckets = await TemplateBucket.find({ projectId: project.id }).lean();
    expect(buckets.reduce((sum, b) => sum + b.count, 0)).toBe(6);
    const stored = await Project.findById(project.id).lean();
    expect(stored.stats.totalLines).toBe(6);
    // Regression (BUG_LOG #2): firstEventAt must be set, not stuck at null.
    const times = events.map((e) => e.ts.getTime());
    expect(stored.stats.firstEventAt.getTime()).toBe(Math.min(...times));
    expect(stored.stats.lastEventAt.getTime()).toBe(Math.max(...times));
  });

  it('keeps raw values when the project disables PII redaction', async () => {
    const { token, project, apiKey } = await setup();
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set(bearer(token))
      .send({ settings: { redactPII: false } })
      .expect(200);
    await send(apiKey, { lines: ['login from 10.1.2.3'] }).expect(200);
    expect((await LogEvent.findOne({ projectId: project.id }).lean()).raw).toBe(
      'login from 10.1.2.3',
    );
  });

  it('counts a repeated batchId once', async () => {
    const { project, apiKey } = await setup();
    const body = { batchId: 'batch-001', lines: threePatterns() };
    await send(apiKey, body).expect(200);
    const again = await send(apiKey, body).expect(200);
    expect(again.body).toMatchObject({ duplicate: true, batchId: 'batch-001', accepted: 6 });
    expect(await LogEvent.countDocuments({ projectId: project.id })).toBe(6);
    const total = (await templatesOf(project.id)).reduce((sum, t) => sum + t.count, 0);
    expect(total).toBe(6);
  });

  it('two concurrent batches give the same totals as two sequential ones', async () => {
    const lines = Array.from({ length: 40 }, (_, i) => threePatterns()[i % 6]);
    const sequential = await setup('sequential');
    await send(sequential.apiKey, { lines }).expect(200);
    await send(sequential.apiKey, { lines }).expect(200);
    const concurrent = await setup('concurrent');
    await Promise.all([
      send(concurrent.apiKey, { lines }).expect(200),
      send(concurrent.apiKey, { lines }).expect(200),
    ]);
    const expected = await templatesOf(sequential.project.id);
    expect(await templatesOf(concurrent.project.id)).toEqual(expected);
    expect(expected).toHaveLength(3);
  });

  it('reuses existing templates after the cache is cleared (restart)', async () => {
    const { project, apiKey } = await setup();
    await send(apiKey, { lines: threePatterns() }).expect(200);
    clearMinerCache();
    const res = await send(apiKey, { lines: threePatterns() }).expect(200);
    expect(res.body.newTemplates).toBe(0);
    expect(await templatesOf(project.id)).toEqual([
      { text: 'payment failed for <EMAIL> code=<NUM>', count: 4 },
      { text: 'server started on port <NUM>', count: 2 },
      { text: 'user <NUM> logged in from <IP>', count: 6 },
    ]);
  });

  it('caches one miner per project and evicts it after 30 idle minutes', async () => {
    const { apiKey } = await setup();
    await send(apiKey, { lines: threePatterns() }).expect(200);
    expect(cachedMinerCount()).toBe(1);
    expect(evictIdleMiners(Date.now() + 29 * 60_000)).toBe(0);
    expect(evictIdleMiners(Date.now() + 30 * 60_000)).toBe(1);
    expect(cachedMinerCount()).toBe(0);
  });

  it('accepts text/plain with batchId and source headers', async () => {
    const { project, apiKey } = await setup();
    const res = await request(app)
      .post('/api/v1/ingest')
      .set('X-API-Key', apiKey)
      .set('Content-Type', 'text/plain')
      .set('X-Batch-Id', 'txt-1')
      .set('X-Source', 'nginx')
      .send(`${threePatterns().join('\n')}\n\n`)
      .expect(200);
    expect(res.body).toMatchObject({ accepted: 6, batchId: 'txt-1' });
    expect((await LogEvent.findOne({ projectId: project.id }).lean()).source).toBe('nginx');
  });

  it('uses receipt time for missing, too-old and far-future timestamps', async () => {
    const { project, apiKey } = await setup();
    const before = Date.now();
    const lines = [
      'no timestamp here',
      `${new Date(Date.now() - 30 * 86_400_000).toISOString()} INFO too old`,
      `${new Date(Date.now() + 60 * 60_000).toISOString()} INFO from the future`,
      `${iso(10)} INFO a fine timestamp`,
    ];
    const res = await send(apiKey, { lines }).expect(200);
    expect(res.body.receiptTimeUsed).toBe(3);
    const fine = await LogEvent.findOne({ projectId: project.id, raw: /fine/ }).lean();
    expect(fine.ts.getTime()).toBeLessThan(before - 9 * 60_000);
  });

  it('skips blank lines, truncates huge lines and accepts unicode', async () => {
    const { project, apiKey } = await setup();
    const res = await send(apiKey, {
      lines: ['   ', 'emoji 🚀 déjà vu 日本語', `big ${'x'.repeat(20_000)}`],
    }).expect(200);
    expect(res.body).toMatchObject({ accepted: 2, skipped: 1 });
    const events = await LogEvent.find({ projectId: project.id }).lean();
    expect(Math.max(...events.map((e) => e.raw.length))).toBe(10_000);
    expect(events.some((e) => e.raw.includes('🚀'))).toBe(true);
  });
});

describe('ingest errors', () => {
  it('rejects a missing or invalid API key with 401', async () => {
    await send('lsk_wrong', { lines: ['a'] }).expect(401);
    await request(app)
      .post('/api/v1/ingest')
      .send({ lines: ['a'] })
      .expect(401);
  });

  it('rejects more than 5,000 lines with 413', async () => {
    const { apiKey } = await setup();
    const res = await send(apiKey, { lines: Array(5001).fill('x') }).expect(413);
    expect(res.body.error).toMatchObject({ code: 'TOO_MANY_LINES', details: { received: 5001 } });
  });

  it('rejects a body over 5 MB with 413', async () => {
    const { apiKey } = await setup();
    const res = await send(apiKey, { lines: ['y'.repeat(6 * 1024 * 1024)] }).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('reports malformed bodies with 400 instead of crashing', async () => {
    const { apiKey } = await setup();
    const bad = await send(apiKey, { lines: 'not-an-array' }).expect(400);
    expect(bad.body.error.details[0].field).toBe('lines');
    await send(apiKey, { lines: ['ok', 42] }).expect(400);
    await send(apiKey, { batchId: 'has spaces', lines: ['ok'] }).expect(400);
    await send(apiKey, {}).expect(400);
  });
});

describe('retention and indexes', () => {
  it('has TTL indexes on events, buckets and batches', async () => {
    const ttl = async (model) =>
      (await model.collection.indexes()).find((i) => i.expireAfterSeconds !== undefined);
    expect(await ttl(LogEvent)).toMatchObject({ key: { expireAt: 1 }, expireAfterSeconds: 0 });
    expect(await ttl(TemplateBucket)).toMatchObject({
      key: { expireAt: 1 },
      expireAfterSeconds: 0,
    });
    expect(await ttl(IngestBatch)).toMatchObject({ expireAfterSeconds: 86_400 });
  });

  it("uses the project's retentionDays for expireAt", async () => {
    const { token, project, apiKey } = await setup();
    await request(app)
      .patch(`/api/projects/${project.id}`)
      .set(bearer(token))
      .send({ settings: { retentionDays: 3 } })
      .expect(200);
    await send(apiKey, { lines: [`${iso(1)} INFO hello`] }).expect(200);
    const event = await LogEvent.findOne({ projectId: project.id }).lean();
    expect(event.expireAt - event.ts).toBe(3 * 86_400_000);
  });

  it('deleting a project removes its templates, events and buckets', async () => {
    const { token, project, apiKey } = await setup();
    await send(apiKey, { lines: threePatterns() }).expect(200);
    await request(app).delete(`/api/projects/${project.id}`).set(bearer(token)).expect(204);
    for (const model of [Template, LogEvent, TemplateBucket]) {
      expect(await model.countDocuments({ projectId: project.id })).toBe(0);
    }
  });
});
