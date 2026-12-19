import request from 'supertest';
import { createApp } from '../../src/app.js';
import { clearMinerCache } from '../../src/modules/ingest/minerRegistry.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, createProject, registerUser } from '../helpers/factories.js';

const app = createApp();
const WORDS = [
  'alpha',
  'bravo',
  'charlie',
  'delta',
  'echo',
  'foxtrot',
  'golf',
  'hotel',
  'india',
  'juliet',
  'kilo',
  'lima',
  'mike',
  'november',
  'oscar',
  'papa',
  'quebec',
  'romeo',
  'sierra',
  'tango',
  'uniform',
  'victor',
  'whiskey',
  'xray',
];
const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

/** 24 word templates (word i has i+1 lines, every 4th is ERROR) + 1 template with regex chars. */
function dataset() {
  const lines = [];
  WORDS.forEach((word, i) => {
    const level = i % 4 === 0 ? 'ERROR' : 'INFO';
    for (let n = 0; n <= i; n += 1)
      lines.push(`${iso(30 - (n % 20))} ${level} ${word} service started id=${n}`);
  });
  lines.push(`${iso(5)} WARN price (USD) is $5.00* now`);
  return lines;
}

let owner;
let project;
let intruder;
beforeAll(async () => {
  await connectTestDb();
  owner = await registerUser(app);
  const main = await createProject(app, owner.token);
  const second = await createProject(app, owner.token, 'second'); // must not leak into main
  project = main.project;
  const ingest = (apiKey, lines) =>
    request(app).post('/api/v1/ingest').set('X-API-Key', apiKey).send({ lines }).expect(200);
  await ingest(main.apiKey, dataset());
  await ingest(second.apiKey, ['other project only line']);
  intruder = await registerUser(app);
});
afterAll(async () => {
  clearMinerCache();
  await clearTestDb();
  await closeTestDb();
});

const get = (path, token = owner.token) =>
  request(app).get(`/api/projects/${project.id}${path}`).set(bearer(token));

describe('GET /templates', () => {
  it('lists templates sorted by count (desc) by default', async () => {
    const res = await get('/templates?limit=5').expect(200);
    expect(res.body.total).toBe(25);
    expect(res.body.items.map((t) => t.count)).toEqual([24, 23, 22, 21, 20]);
    expect(res.body.items[0]).toMatchObject({
      text: 'xray service started id=<NUM>',
      status: 'active',
      levelCounts: { info: 24 },
    });
  });

  it('pages through every template exactly once', async () => {
    const seen = [];
    for (let page = 1; page <= 3; page += 1) {
      const res = await get(`/templates?limit=10&page=${page}&sort=count&order=asc`).expect(200);
      seen.push(...res.body.items.map((t) => t.id));
    }
    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25);
  });

  it('sorts ascending and by lastSeen', async () => {
    const asc = await get('/templates?order=asc&limit=3').expect(200);
    expect(asc.body.items.map((t) => t.count)).toEqual([1, 1, 2]);
    const recent = await get('/templates?sort=lastSeen&limit=1').expect(200);
    expect(recent.body.items[0].text).toBe('price (USD) is $<NUM>* now');
  });

  it('filters by level', async () => {
    const res = await get('/templates?level=error&limit=100').expect(200);
    expect(res.body.total).toBe(6);
    expect(res.body.items.every((t) => t.levelCounts.error > 0)).toBe(true);
  });

  it('treats q as literal text, so regex characters are safe', async () => {
    expect((await get('/templates?q=(USD)').expect(200)).body.total).toBe(1);
    expect((await get('/templates?q=.*').expect(200)).body.total).toBe(0);
    expect((await get('/templates?q=[').expect(200)).body.total).toBe(0);
    expect((await get('/templates?q=ALPHA').expect(200)).body.total).toBe(1);
  });

  it.each([
    ['sort=bogus', 'sort'],
    ['limit=0', 'limit'],
    ['limit=101', 'limit'],
    ['page=-1', 'page'],
    ['level=nope', 'level'],
    ['order=up', 'order'],
    ['unknown=1', 'query'],
  ])('rejects %s with 400', async (qs, field) => {
    const res = await get(`/templates?${qs}`).expect(400);
    expect(res.body.error.details.some((d) => d.field === field || d.location === field)).toBe(
      true,
    );
  });
});

describe('template detail, timeline and events', () => {
  let tid;
  beforeAll(async () => {
    tid = (await get('/templates?limit=1').expect(200)).body.items[0].id; // xray: 24 lines
  });

  it('returns one template', async () => {
    const res = await get(`/templates/${tid}`).expect(200);
    expect(res.body.template).toMatchObject({ id: tid, count: 24 });
    expect(res.body.template.samples.length).toBeLessThanOrEqual(5);
  });

  it('404s for unknown and malformed template ids', async () => {
    await get('/templates/00000000-0000-0000-0000-000000000000').expect(404);
    await get('/templates/not-a-uuid').expect(404);
  });

  it('builds a dense timeline from buckets', async () => {
    const res = await get(`/templates/${tid}/timeline?range=1h`).expect(200);
    expect(res.body.points).toHaveLength(60);
    expect(res.body.points.reduce((sum, p) => sum + p.count, 0)).toBe(24);
    await get(`/templates/${tid}/timeline?range=2y`).expect(400);
  });

  it('pages events newest-first with a cursor, without duplicates, and extracts params', async () => {
    const ids = [];
    let cursor = null;
    do {
      const qs = `limit=10${cursor ? `&cursor=${cursor}` : ''}`;
      const res = await get(`/templates/${tid}/events?${qs}`).expect(200);
      ids.push(...res.body.items.map((e) => e.id));
      const times = res.body.items.map((e) => new Date(e.ts).getTime());
      expect(times).toEqual([...times].sort((a, b) => b - a));
      expect(res.body.items[0].params).toEqual([
        { position: 3, value: expect.stringMatching(/^id=\d+$/) },
      ]);
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(ids).toHaveLength(24);
    expect(new Set(ids).size).toBe(24);
  });

  it('rejects a tampered cursor with 400', async () => {
    const res = await get(`/templates/${tid}/events?cursor=bm90LWpzb24`).expect(400);
    expect(res.body.error.details[0].field).toBe('cursor');
  });
});

describe('GET /stats/overview', () => {
  it('summarises totals, volume and top templates', async () => {
    const res = await get('/stats/overview?range=1h').expect(200);
    const lines = (24 * 25) / 2 + 1; // 1+2+…+24, plus the price line
    expect(res.body.totals).toEqual({
      lines,
      templates: 25,
      compressionRatio: Math.round((lines / 25) * 10) / 10,
      errorLines: 1 + 5 + 9 + 13 + 17 + 21,
      errorRate: (1 + 5 + 9 + 13 + 17 + 21) / lines,
      newTemplates24h: 25,
    });
    expect(res.body.volume.points.reduce((sum, p) => sum + p.count, 0)).toBe(lines);
    expect(res.body.topTemplates).toHaveLength(10);
    expect(res.body.topTemplates[0].count).toBe(24);
  });
});

describe('isolation between users', () => {
  it.each(['/templates', '/stats/overview'])(
    "another user's request for %s is a 404",
    async (path) => {
      const res = await get(path, intruder.token).expect(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('cannot read a template, its timeline or events through another project', async () => {
    const tid = (await get('/templates?limit=1')).body.items[0].id;
    const { project: own } = await createProject(app, intruder.token);
    for (const suffix of ['', '/timeline', '/events']) {
      await request(app)
        .get(`/api/projects/${own.id}/templates/${tid}${suffix}`)
        .set(bearer(intruder.token))
        .expect(404);
    }
  });

  it('requires authentication', async () => {
    await request(app).get(`/api/projects/${project.id}/templates`).expect(401);
  });
});
