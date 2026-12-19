# LogSift: Build Plan

This is the original build plan. Amendments agreed before coding are marked **[Amended]**
and justified in [DECISIONS.md](DECISIONS.md).

> **Historical document.** After Phase 1 the scope was trimmed to v1 (D-028): Phase 7–9
> features, the bench and e2e scripts and several endpoints listed below were deferred to v2.
> What was actually built is in [PHASE_NOTES.md](PHASE_NOTES.md) and the README.

---

## 1. Product definition

LogSift turns millions of raw log lines into a few hundred patterns (templates), then
tells a team which patterns are new and which are spiking.

- **Problem:** small teams drown in logs. Search shows lines, not structure, and
  enterprise tools are expensive and heavy to set up.
- **Users:** developers and on-call engineers. One account owns several projects. Each
  project has an API key that services use to ship logs.
- **Core promise:** 5 million lines become 143 patterns, and the team is told when a new
  pattern appears or one explodes.
- **Non-goals for v1:** replacing full log analytics, agents, billing, SSO, multi-instance
  clustering (listed in the README roadmap).

### Feature catalog and phase map

| Tag         | Features                                                                                            | Phase       |
| ----------- | --------------------------------------------------------------------------------------------------- | ----------- |
| Setup       | Repo skeleton, tooling, docs, Docker MongoDB, CI stub                                               | 0           |
| MVP         | F8 auth, projects, API keys                                                                         | 1           |
| MVP         | F2 masking and PII redaction, F3 mining engine, F9 playground                                       | 2           |
| MVP         | F1 ingestion, F7 retention                                                                          | 3           |
| MVP         | F4 explorer, F5 detail, F6 search, F16 overview (backend)                                           | 4           |
| MVP         | All UI screens                                                                                      | 5           |
| MVP         | F10 new patterns and deploy markers, F11 spikes, F12 anomaly inbox                                  | 6           |
| Next        | F14 template management, F17 export, F13 alert webhooks, F15 compare windows                        | 7           |
| MVP (basic) | F18 rate limits and quota, security hardening                                                       | 8           |
| Roadmap     | F19 audit log, team roles, live tail, CLI shipper, embedding merge, multi-instance scaling, billing | README only |

### Working rules (apply to every phase)

- Work only on the current phase. No dependency is added without stating why.
- Every new file is explained in 2–3 lines.
- Tests are written together with the code, run, and the results shown.
- Section 3 conventions are followed; anything that looks wrong is raised before coding.
- Everything stays local: no commits or pushes to the remote unless explicitly asked.

---

## 2. Evaluation rubric mapped to design

| Criterion (weight)                        | How this plan earns it                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Technical skills and implementation (25%) | Own Drain-style algorithm, per-project concurrency control, pre-aggregated time buckets, TTL retention, anomaly detection |
| Code quality and maintainability (20%)    | Layered modules, pure core with no framework imports, Zod validation at every boundary, ESLint and Prettier, CI           |
| Problem-solving (15%)                     | docs/DECISIONS.md with trade-offs, docs/BUG_LOG.md with real bugs and fixes                                               |
| AI tool usage (15%)                       | README sections 8–9: how Code0 was used, with concrete tasks                                                              |
| Functionality and testing (10%)           | Unit tests on the core, integration tests on every API, an end-to-end smoke script, coverage thresholds                   |
| GitHub and documentation (10%)            | Branch per phase, Conventional Commits, README with all nine required items, diagram, screenshots                         |
| Independent understanding (5%)            | The author explaining the algorithm in their own words; pure functions traceable by hand                                  |

---

## 3. Stack, conventions and structure

**Stack:** Node 20+, Express 4, MongoDB 7 with Mongoose 8, React 18 with Vite, React Router,
TanStack Query, Recharts. Libraries: Zod, jsonwebtoken, bcryptjs, helmet, cors,
express-rate-limit, multer, pino. Tests: Jest, Supertest, Vitest with React Testing
Library for a few UI tests. Tooling: ESLint, Prettier, Docker Compose (MongoDB), GitHub
Actions, npm workspaces.

**[Amended]** Integration tests use the Docker MongoDB (`MONGO_URL_TEST`) instead of
mongodb-memory-server. CI runs the same `mongo:7` image as a service container. Node
engine is `>=20.19`; CI runs Node 20 and 22.

**Conventions**

- JavaScript with ES modules and JSDoc on public functions.
- Layers: route → controller → service → model. No business logic in controllers.
- `core/` imports nothing from Express or Mongoose (enforced by ESLint `no-restricted-imports`).
- Every input is validated with Zod. Errors use one `AppError` class and one JSON shape:
  `{ "error": { "code", "message", "details" } }`.
- No `console.log` (ESLint `no-console: error`); use pino with a request id. Never log
  secrets or API keys.
- Environment variables are validated at startup, and the server fails fast.
- Functions stay under about 40 lines (ESLint `max-lines-per-function` warning).
- Conventional Commits.

**Structure**

```
logsift/
  server/src/{app.js, server.js, config/, core/, middleware/,
              modules/{auth,projects,ingest,templates,events,anomalies,alerts}/, jobs/}
  server/tests/{unit,integration,fixtures}/
  server/scripts/{seed.js, bench.js, e2e-smoke.js}
  client/src/{api,components,pages,hooks,lib}/
  docs/{PLAN.md, ARCHITECTURE.md, API.md, DECISIONS.md, BUG_LOG.md, PHASE_NOTES.md,
        USAGE.md, samples/, screenshots/}
  README.md, docker-compose.yml, .env.example, .github/workflows/ci.yml
```

**[Amended]** `README.md` lives at the repository root (GitHub only renders it there); all
other documentation lives in `docs/`.

---

## 4. Data model and indexes

- **User:** email (unique, lowercase), passwordHash, name.
- **Project:** ownerId, name, apiKeyHash, apiKeyPrefix, settings {similarity 0.5, depth 4,
  maxChildren 100, retentionDays 7, redactPII true, maskRules[]}, dailyQuota, createdAt.
  - **[Amended]** `apiKeyHash` is SHA-256 of the key (unique index), not bcrypt. Keys are
    high-entropy random strings, so a fast hash is safe and allows an O(1) indexed lookup
    per ingest request. bcrypt stays for user passwords.
- **Template:** projectId, clusterId (uuid created by the core), tokens[], text, count,
  firstSeen, lastSeen, levelCounts, samples (max 5), label, status (active | ignored),
  mergedInto. Unique index on {projectId, clusterId}; indexes on {projectId, count} and
  {projectId, lastSeen}.
- **LogEvent:** projectId, clusterId, ts, level, raw (PII-redacted), source, expireAt.
  Indexes: {projectId, ts desc}; {projectId, clusterId, ts desc}; TTL on expireAt with
  expireAfterSeconds 0. Parameters are not stored; they are computed on read from raw and
  the current template.
- **TemplateBucket:** projectId, clusterId, bucketStart (1 minute), count, expireAt. Unique on
  {projectId, clusterId, bucketStart}. Written with `$inc` upserts so charts and spike
  detection never scan raw events.
- **IngestBatch:** projectId, batchId (unique together), status, createdAt, TTL 24 hours.
- **Anomaly:** projectId, type (new_template | spike), clusterId, detectedAt, details,
  severity, status (open | acknowledged | resolved).
- **Deploy:** projectId, version, ts.
- **AlertRule / AlertDelivery:** added in Phase 7.

**Why expireAt with TTL 0:** one TTL index has a single expireAfterSeconds value for the
whole collection. A per-document expireAt date lets each project have its own retention.

---

## 5. Core algorithm specification (`server/src/core`)

Pure functions, no I/O.

1. **Tokenize:** split on whitespace.
2. **Mask (token-preserving):** replace patterns inside a token without splitting it, so the
   token count never changes. Built-ins: IPv4 → `<IP>`, UUID → `<UUID>`, ISO and common
   timestamps → `<TS>`, hex of 8+ chars → `<HEX>`, digits → `<NUM>`, emails → `<EMAIL>`,
   13–19 digit numbers passing Luhn → `<CARD>`. Custom project regex rules apply last.
   - **[Amended]** Fixed order: `TS → UUID → IP → EMAIL → CARD → HEX → NUM → custom`.
     Order matters because `<NUM>` would otherwise consume the digits of IPs, timestamps
     and cards.
   - **[Amended]** `<HEX>` requires at least one digit, so plain words made only of a–f
     letters (`deadbeef`, `acceded`, `defaced`) are not masked.
   - **[Amended]** PII redaction (`redactPII`) applies `<EMAIL>`, `<CARD>` and `<IP>` to
     the stored `raw`, also token-preserving so parameter positions still line up.
3. **Tree:** root → token-count node → prefix-token nodes → leaf holding a list of
   clusters. If a prefix token is masked or contains a digit, route through the wildcard
   key. If a node exceeds maxChildren, route to the wildcard child.
   - **[Amended]** `depth` follows Drain semantics: the number of prefix-token levels is
     `depth − 2` (root and leaf count as levels). Default `depth = 4` → 2 prefix tokens.
     `depth = 3` gives exactly the single first-token level described originally.
4. **Similarity:** for a leaf cluster, similarity = (positions where the template token
   equals the line token and is not a wildcard) ÷ token count. Pick the best cluster at or
   above the threshold; break ties by higher count.
5. **Update:** on a match, every differing position becomes `<*>`, and the result reports
   whether the template changed. Otherwise create a new cluster with a fresh clusterId.
6. **API:** `insert(line)` → `{clusterId, template, isNew, changed}`.
   `extractParams(template, rawLine)` returns values at wildcard and placeholder positions.
   `toTemplates()` / `fromTemplates()` serialize and rebuild the tree.
7. **Spike detection (pure):** `detectSpike(history, current, {minCount 20, sigma 3,
minRatio 3, alpha 0.3})`. Exponentially weighted mean and variance over the previous 60
   buckets. Flag only if count ≥ minCount, ≥ minRatio × mean, and > mean + sigma × std.
   - **[Amended]** TemplateBucket only stores minutes that had events. The caller
     zero-fills missing minutes before calling `detectSpike`, otherwise the mean is
     inflated and real spikes are missed.
8. **[Amended] Multi-line joining (within a batch):** a line is a continuation of the
   previous line if it starts with whitespace, `at `, `Caused by:` or `...`.

---

## 6. API contract

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`.
- **Projects:** `GET`/`POST /api/projects`; `GET`/`PATCH`/`DELETE /api/projects/:id`;
  `POST /api/projects/:id/rotate-key`. Another user's project returns **404**, not 403.
- **Playground:** `POST /api/mine/preview` (JWT, up to 2,000 lines, nothing stored).
- **Ingest** (API key in `X-API-Key`): `POST /api/v1/ingest` with JSON
  `{batchId?, lines[]}` or `text/plain`; `POST /api/v1/ingest/file` (multipart);
  `POST /api/v1/deploys`.
- **Templates:** `GET /api/projects/:id/templates` (sort, level, status, q, page, limit).
  `GET /templates/:tid`, `/templates/:tid/timeline` (from, to, interval),
  `/templates/:tid/params`, `/templates/:tid/events`. `PATCH /templates/:tid`.
  `POST /templates/merge`.
- **Events:** `GET /api/projects/:id/events` (time range required, q, level, templateId,
  cursor).
- **Overview:** `GET /api/projects/:id/stats/overview`.
- **Anomalies:** `GET`/`PATCH /api/projects/:id/anomalies`.
- **Compare:** `GET /api/projects/:id/compare`.
- **Export:** `GET /api/projects/:id/export/templates.csv`.
- **Health:** `GET /health` and `GET /ready`.

**[Amended]** The client stores the JWT as a Bearer token in `localStorage` for v1
(see D-010).

---

## 7. README requirements

In this order: 1 project name and description; 2 features; 3 technologies; 4 architecture
(diagram and module map); 5 setup and installation; 6 how to run (app, tests, seed);
7 screenshots or demo link; 8 AI development experience with Code0; 9 the 3–5 specific
Code0 tasks. Also link the architecture, API and decisions documents.

## 8. Known limitations (stated openly)

The v1 trade-offs (single instance, no transactions, JWT in `localStorage`) are recorded in
[ARCHITECTURE.md](ARCHITECTURE.md#concurrency-model) and [DECISIONS.md](DECISIONS.md)
(D-010, D-020); deferred features are in the README roadmap.
