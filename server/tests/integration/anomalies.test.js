import request from 'supertest';
import { createApp } from '../../src/app.js';
import { Anomaly } from '../../src/modules/anomalies/anomaly.model.js';
import { runSpikeDetection } from '../../src/modules/anomalies/anomalies.service.js';
import { clearMinerCache } from '../../src/modules/ingest/minerRegistry.js';
import { clearTestDb, closeTestDb, connectTestDb } from '../helpers/db.js';
import { bearer, createProject, registerUser } from '../helpers/factories.js';

const app = createApp();
const MINUTE = 60_000;

beforeAll(connectTestDb);
afterEach(async () => {
  clearMinerCache();
  await clearTestDb();
});
afterAll(closeTestDb);

/** The minute that closed two minutes ago: safely in the past for the whole test. */
const burstMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE - 2 * MINUTE;
const at = (t, level, text) => `${new Date(t).toISOString()} ${level} ${text}`;

async function setup() {
  const user = await registerUser(app);
  const { project, apiKey } = await createProject(app, user.token);
  const ingest = (lines) =>
    request(app).post('/api/v1/ingest').set('X-API-Key', apiKey).send({ lines }).expect(200);
  return { user, project, ingest };
}

/** `count` lines of a steady pattern spread evenly between two times. */
const steady = (count, from, to, text = 'heartbeat ok from worker') =>
  Array.from({ length: count }, (_, i) =>
    at(from + ((to - from) * i) / count, 'INFO', `${text} ${i}`),
  );

const anomaliesOf = (project, type) => Anomaly.find({ projectId: project.id, type }).lean();

describe('new-pattern anomalies', () => {
  it('are suppressed during warm-up (first batch, every pattern is new)', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    const res = await ingest([...steady(600, t - 40 * MINUTE, t), at(t, 'ERROR', 'disk on fire')]);
    expect(res.body.newTemplates).toBe(2);
    expect(await anomaliesOf(project, 'new_template')).toHaveLength(0);
  });

  it('are suppressed while the project has fewer than 500 lines', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    await ingest(steady(100, t - 40 * MINUTE, t - 20 * MINUTE));
    await ingest([at(t, 'ERROR', 'disk on fire')]);
    expect(await anomaliesOf(project, 'new_template')).toHaveLength(0);
  });

  it('are suppressed within 10 minutes of the first event', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    await ingest(steady(600, t - 5 * MINUTE, t - 4 * MINUTE));
    await ingest([at(t, 'ERROR', 'disk on fire')]);
    expect(await anomaliesOf(project, 'new_template')).toHaveLength(0);
  });

  it('after warm-up, a new pattern creates exactly one anomaly with level-based severity', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    await ingest(steady(600, t - 40 * MINUTE, t - 20 * MINUTE));
    await ingest([at(t, 'ERROR', 'disk 3 on fire'), at(t, 'WARN', 'cache cold for shard 2')]);
    await ingest([at(t, 'ERROR', 'disk 4 on fire')]); // same pattern again: not new
    const found = await anomaliesOf(project, 'new_template');
    expect(found).toHaveLength(2);
    const byTemplate = Object.fromEntries(found.map((a) => [a.details.template, a.severity]));
    expect(byTemplate).toEqual({
      'disk <NUM> on fire': 'high',
      'cache cold for shard <NUM>': 'medium',
    });
  });
});

describe('spike anomalies', () => {
  it('a baseline plus a burst gives exactly one spike; re-running creates no duplicate', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    const baseline = steady(80, t - 40 * MINUTE, t, 'queue depth check'); // ~2 per minute
    const burst = (minute) => steady(60, minute, minute + 50_000, 'queue depth check');
    await ingest([...baseline, ...burst(t), ...burst(t + MINUTE)]);

    const first = await runSpikeDetection();
    expect(first.created).toBe(1); // minute t; minute t+1 is inside the 15-minute cooldown
    const again = await runSpikeDetection();
    expect(again.created).toBe(0);

    const spikes = await anomaliesOf(project, 'spike');
    expect(spikes).toHaveLength(1);
    expect(spikes[0]).toMatchObject({
      severity: 'high',
      status: 'open',
      details: { template: 'queue depth check <NUM>', count: 60 },
    });
    expect(spikes[0].details.bucketStart.getTime()).toBe(t);
  });

  it('a small burst below minCount is ignored', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    await ingest([
      ...steady(40, t - 40 * MINUTE, t, 'rare job'),
      ...steady(15, t, t + 50_000, 'rare job'),
    ]);
    await runSpikeDetection();
    expect(await anomaliesOf(project, 'spike')).toHaveLength(0);
  });

  it('steady high volume is not a spike', async () => {
    const { project, ingest } = await setup();
    const t = burstMinute();
    await ingest(steady(1200, t - 40 * MINUTE, t + MINUTE, 'GET /health 200'));
    await runSpikeDetection();
    expect(await anomaliesOf(project, 'spike')).toHaveLength(0);
  });
});

describe('anomaly endpoints', () => {
  async function withAnomaly() {
    const ctx = await setup();
    const t = burstMinute();
    await ctx.ingest(steady(600, t - 40 * MINUTE, t - 20 * MINUTE));
    await ctx.ingest([at(t, 'ERROR', 'disk on fire')]);
    const [anomaly] = await anomaliesOf(ctx.project, 'new_template');
    return { ...ctx, aid: String(anomaly._id) };
  }

  const url = (project, suffix = '') => `/api/projects/${project.id}/anomalies${suffix}`;

  it('lists anomalies with the open count, and filters by status and type', async () => {
    const { user, project } = await withAnomaly();
    const res = await request(app).get(url(project)).set(bearer(user.token)).expect(200);
    expect(res.body.open).toBe(1);
    expect(res.body.items[0]).toMatchObject({
      type: 'new_template',
      severity: 'high',
      status: 'open',
      templateId: expect.any(String),
      details: { template: 'disk on fire' },
    });
    const none = await request(app)
      .get(url(project, '?type=spike'))
      .set(bearer(user.token))
      .expect(200);
    expect(none.body.items).toHaveLength(0);
    await request(app).get(url(project, '?status=bogus')).set(bearer(user.token)).expect(400);
  });

  it('acknowledges and resolves an anomaly', async () => {
    const { user, project, aid } = await withAnomaly();
    for (const status of ['acknowledged', 'resolved']) {
      const res = await request(app)
        .patch(url(project, `/${aid}`))
        .set(bearer(user.token))
        .send({ status })
        .expect(200);
      expect(res.body.anomaly.status).toBe(status);
    }
    const overview = await request(app)
      .get(`/api/projects/${project.id}/stats/overview`)
      .set(bearer(user.token))
      .expect(200);
    expect(overview.body.anomalies).toEqual({ open: 0 });
  });

  it('rejects an invalid status and unknown ids', async () => {
    const { user, project, aid } = await withAnomaly();
    await request(app)
      .patch(url(project, `/${aid}`))
      .set(bearer(user.token))
      .send({ status: 'deleted' })
      .expect(400);
    await request(app)
      .patch(url(project, '/not-an-id'))
      .set(bearer(user.token))
      .send({ status: 'resolved' })
      .expect(404);
  });

  it("another user cannot list or change the project's anomalies", async () => {
    const { project, aid } = await withAnomaly();
    const other = await registerUser(app);
    await request(app).get(url(project)).set(bearer(other.token)).expect(404);
    const { project: own } = await createProject(app, other.token);
    await request(app)
      .patch(url(own, `/${aid}`))
      .set(bearer(other.token))
      .send({ status: 'resolved' })
      .expect(404);
  });

  it('deleting the project removes its anomalies', async () => {
    const { user, project } = await withAnomaly();
    await request(app).delete(`/api/projects/${project.id}`).set(bearer(user.token)).expect(204);
    expect(await Anomaly.countDocuments({ projectId: project.id })).toBe(0);
  });
});
