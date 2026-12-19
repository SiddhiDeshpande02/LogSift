# Phase Notes

One section per phase: scope, what was built, how it was verified, open items.

---

## Phase 0: Repository skeleton

**Scope:** folder structure, tooling, environment templates, local MongoDB, CI stub, docs.

**Built**

- npm workspaces (`server`, `client`) with root scripts: `lint`, `format`, `format:check`,
  `test`, `db:up`, `db:down`.
- ESLint 10 flat config enforcing no-console, 40-line functions (warn) and a pure `core/`.
- Prettier config; `.gitattributes` forces LF line endings.
- `.env.example` (server) and `client/.env.example`.
- `docker-compose.yml` with MongoDB 7 bound to localhost, with a health check.
- GitHub Actions workflow: Node 20/22 matrix, MongoDB service, lint → format → test.
- Docs: PLAN, ARCHITECTURE, API, DECISIONS, BUG_LOG, this file; README at the root.
  (KNOWN_LIMITATIONS, an ALGORITHM outline and CODE0_LOG were also started here and later
  removed.)

**Verified**

- `npm install` and `npm run lint`, `npm run format:check` pass.
- `docker compose config` is valid; `npm run db:up` brings MongoDB to `healthy` and a
  `ping` returns `{ ok: 1 }`.

**Not done (by design):** no application code, no runtime dependencies, no commits.
The remaining Phase 0 items were carried into Phase 1 (marked **[P0 carry-over]** below).

---

## Phase 1: Auth and projects (F8)

**Scope:** the Phase 0 runtime foundation that was still missing, then accounts, projects and
API keys.

**Built**

- **[P0 carry-over]** Env schema (`config/env.js`, Zod) validated at startup; an invalid
  environment prints every bad variable and exits with code 1, without a stack trace.
- **[P0 carry-over]** `app.js` / `server.js` split (D-013), graceful shutdown.
- **[P0 carry-over]** pino logger with secret redaction, request-id middleware, `AppError`,
  central error handler, 404 handler, `asyncHandler`.
- **[P0 carry-over]** `GET /health` and `GET /ready` (503 when MongoDB is down).
- **[P0 carry-over]** Jest + Supertest against the Docker MongoDB; coverage thresholds;
  scripts `dev`, `start`, `test`, `test:coverage`, `seed`; CI runs `test:coverage`.
- User model; register / login / me with Zod; bcrypt; 1-hour JWT; `requireAuth`.
- Project CRUD scoped to the owner (404 for other users' projects and malformed ids).
- API keys: `lsk_` + 32 random bytes (base64url); only the SHA-256 hash and the first 8
  characters are stored; the key is returned only on create and rotate.
- `requireApiKey` middleware resolving `req.project` from `X-API-Key` (used by ingest in
  Phase 3).
- `scripts/seed.js`: demo user + project, prints a fresh API key.

**Verified**

- 64 tests (3 unit, 5 integration suites), all passing; coverage 98% lines / 95% branches.
- Manual run: seed, login, `/me`, project list, field-level 400, wrong-password 401.
- Database inspection: no plaintext password or API key in `users` / `projects`.
- `docker stop logsift-mongo` → `/ready` 503 while `/health` stays 200; after restart
  `/ready` returns 200 again without restarting the API.
- Server logs contain no headers, tokens or keys.

**Open items for later phases**

- Deleting a project does not yet delete its templates/events (those collections arrive in
  Phases 3–4; cascade delete is added there).
- Rate limiting on login/register comes with Phase 8.

---

## Scope change: v1

After Phase 1 the plan was trimmed to a v1 that delivers the full core loop (D-028). The
Phase 2–10 items left out are listed in the README roadmap. Phases
below are numbered as in PLAN.md; Phase 6 was built before Phase 5 so the UI could show real
anomalies.

## Phase 2: Mining engine and playground API (F2, F3, F9)

**Built**

- `core/`: tokenizer, token-preserving masker (TS, UUID, IP, EMAIL, CARD with Luhn, HEX,
  NUM, custom rules), `redactPII`, Drain-style `TemplateMiner` (insert, match, merge,
  rebuild from stored templates), `extractParams`, `parseLine` (leading timestamp + level),
  EWMA `detectSpike` and `inCooldown`. No framework or database imports (lint-enforced).
- `POST /api/mine/preview` with a throwaway miner.
- Fixture generator and a 200-line sample log with 12 known patterns.

**Verified:** 78 core tests at 100% line coverage; the fixture yields exactly 12 templates and
the result is stable across shuffled input orders. 149 tests in total.

## Phase 3: Ingestion and persistence (F1, F7)

**Built:** `POST /api/v1/ingest` (JSON and text/plain), size and line limits, idempotent
batches (`IngestBatch`, 24 h TTL, 409 while processing), per-project queue, miner cache with
idle eviction, persistence order D-020, TTL on events and buckets, cascade delete, seed via
HTTP (D-026).

**Verified:** 170 tests. Seed of 20,240 lines → 16 templates, with
events = `stats.totalLines` = sum of template counts; 101,040 lines in 5.4 s (~18.6k
lines/s). Bug #1 found here.

## Phase 4: Query APIs (F4, F5, F16)

**Built:** template list (sort, level, literal search, pages), detail, zero-filled timeline
from minute buckets, per-template events with keyset cursor and parameters, project overview.

**Verified:** 192 tests.

## Phase 6: Anomaly engine (F10, F12)

**Built:** `new_template` anomalies after each batch (with warm-up, D-023), spike job on closed
buckets (D-024), anomaly list and status updates, open count in the overview, hooks D-025.

**Verified:** 206 tests; lint clean. Live run: seed, wait ~65 s → one `new_template`
("cache eviction storm…", high) and one spike ("payment gateway timeout…", 36 lines/min vs
baseline 2.5, ratio 14.1, high). Bug #2 found here.

## Phase 5: Web client

**Built:** React 18 + Vite SPA: login/register, projects (create with reveal-once API key and
a ready-to-run curl), overview (stat cards, volume chart, top templates), template explorer,
template detail (chart, raw events with highlighted parameters), anomaly inbox
(acknowledge/resolve/reopen), settings (mining parameters, key rotation, delete), playground.
One API client with a single error type; TanStack Query with 10 s polling on live screens.

**Verified**

- 8 Vitest + React Testing Library tests: `TemplateText` (placeholder chips),
  `TemplateTable` (sort state and `aria-sort`), `ErrorState` (API vs network errors).
- `vite build` succeeds; lint and Prettier clean. ESLint checked to flag unused JSX imports.
- Live check against the seeded API from the dev origin: CORS preflight, login, and every
  call the pages make (overview, filtered templates, detail, timeline, events, anomalies,
  preview, settings PATCH) return the shapes the pages read.
- Full server suite still 206/206; coverage 96.5% lines overall, 100% lines in `core/`.
- Bug #3 found here.

**Not verified by automation:** visual layout and click-through in a real browser (left for
the author's review).

## Phase 10: Documentation

**Built:** API reference for every v1 endpoint, architecture flows (ingest, concurrency,
anomaly detection, web client), decisions D-020 to D-028, bug log, usage guide
([USAGE.md](USAGE.md)), a 100-line sample log for the playground, screenshots in the README.

**Verified:** a fresh local `git clone` contains the test fixtures (bug #4) and no `.env`;
no API key or secret appears in tracked files or history; the API-key screenshot is redacted.
