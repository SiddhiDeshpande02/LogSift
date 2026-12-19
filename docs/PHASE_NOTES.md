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
- Docs: PLAN, ARCHITECTURE, API, DECISIONS, KNOWN_LIMITATIONS, ALGORITHM outline,
  BUG_LOG, CODE0_LOG, this file; README at the root.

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
