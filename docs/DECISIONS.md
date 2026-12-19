# Design Decisions

Each entry records the context, the options considered, the choice and its trade-off.
Newest entries go at the bottom.

---

## D-001 Hash API keys with SHA-256, not bcrypt

- **Context:** every ingest request authenticates with `X-API-Key`. bcrypt is salted, so a
  key cannot be looked up by hash; the server would have to compare against every project's
  hash, and each compare costs ~50–100 ms by design.
- **Options:** bcrypt + scan; bcrypt keyed by prefix; SHA-256 with a unique index.
- **Choice:** SHA-256 of the full key, unique index on `apiKeyHash`. `apiKeyPrefix` is kept
  for display ("ls_ab12…"). The plaintext key is shown once on create/rotate.
- **Trade-off:** SHA-256 is fast, which matters for low-entropy passwords but not for
  32-byte random keys (brute force is infeasible). bcrypt remains for user passwords.

## D-002 `depth` follows Drain semantics (`depth − 2` prefix tokens)

- **Context:** the spec describes one first-token level but sets `depth: 4`.
- **Choice:** prefix levels = `depth − 2`, as in the Drain paper and Drain3. Default 4 → two
  prefix tokens, giving finer routing and fewer similarity comparisons per leaf.
- **Trade-off:** more tree nodes; setting `depth = 3` reproduces the single-level tree.

## D-003 Masking order and the `<HEX>` digit rule

- **Context:** masks run inside a token; a greedy `<NUM>` would destroy IPs, timestamps and
  card numbers, and an all-letters hex rule masks normal words.
- **Choice:** order `TS → UUID → IP → EMAIL → CARD → HEX → NUM → custom`; `<HEX>` needs at
  least one digit.
- **Trade-off:** an all-letter hex id (rare) is left unmasked; it will still be turned into
  `<*>` by the tree once it varies.

## D-004 Zero-fill bucket history before spike detection

- **Context:** TemplateBucket only stores minutes with traffic. Feeding the sparse series to
  an EWMA overstates the mean for bursty templates.
- **Choice:** the service builds a dense 60-minute array (missing minutes = 0); `detectSpike`
  stays pure and assumes a dense series.

## D-005 Multi-line joining heuristic (deferred to v2)

- **Planned:** a line starting with whitespace, `at `, `Caused by:` or `...` is appended to
  the previous line in the same batch. Works for Java/Node/Python stack traces.
- **Trade-off:** joining would not span batches.
- **Status:** not built in v1 (D-028); every line is currently its own event.

## D-006 Docker MongoDB for tests instead of mongodb-memory-server

- **Context:** mongodb-memory-server downloads a ~100 MB binary on first run.
- **Choice:** integration tests use `MONGO_URL_TEST` on the Docker instance; each test file
  uses its own database name and drops it afterwards. CI uses a `mongo:7` service container.
- **Trade-off:** Docker must be running for `npm test`; unit tests on `core/` do not need it.

## D-007 Jest with native ES modules

- **Context:** the codebase is ESM; Jest's ESM support is still flagged experimental.
- **Choice:** keep Jest (spec), run with `NODE_OPTIONS=--experimental-vm-modules`, mock with
  `jest.unstable_mockModule`, prefer dependency injection so few mocks are needed.

## D-008 npm workspaces monorepo

- **Choice:** one root `package.json` with workspaces `server` and `client`; shared ESLint
  and Prettier config at the root; one `npm ci` in CI.

## D-009 README at repo root, everything else in `docs/`

- **Context:** GitHub renders only a root (or `.github/`) README on the repo page.

## D-010 JWT in `localStorage` for v1

- **Choice:** the SPA sends `Authorization: Bearer <token>`; no cookies, so no CSRF surface.
- **Trade-off:** a successful XSS could read the token. Mitigated by React's escaping, a
  strict helmet CSP and short token lifetime. httpOnly cookies are on the roadmap.

## D-011 Enforce conventions with lint rules where possible

- `no-console: error`, `max-lines-per-function: 40 (warn)`, and `no-restricted-imports` that
  blocks `express`, `mongoose`, `fs`, `http` and app layers from `server/src/core/**`.
- `.gitattributes` forces LF so Prettier checks agree between Windows and Linux CI.

## D-012 Node engine `>=20.19`

- **Context:** spec says Node 20; local machine runs Node 26.
- **Choice:** `engines >=20.19`, CI on Node 20 and 22, so only APIs available in Node 20 are
  used. 20.19 (not 20.0) because ESLint 10 requires it, and it also gives `--env-file`.
  ESLint 9 was tried first but is no longer supported upstream.

## D-013 Split `app.js` (build) from `server.js` (run)

- **Context:** tests need the full middleware stack without opening a port or a real
  database connection.
- **Choice:** `createApp()` in `app.js` only assembles Express. `server.js` validates the
  environment, connects MongoDB, calls `listen()` and handles SIGINT/SIGTERM. Supertest
  imports `createApp()` directly and binds an ephemeral port per request.
- **Detail:** `server.js` validates the environment _before_ importing the logger and app
  (dynamic `import()`), because those modules read the config when they load. Otherwise a
  bad `.env` would crash with a stack trace instead of the clear message.

## D-014 `server/src/lib/` and `modules/health/` (additions to the Section 3 tree)

- `AppError` and `asyncHandler` are used by services and middleware alike, so they fit
  neither `middleware/` nor `core/` (which is reserved for the pure algorithms).
- Health endpoints get their own module, so `app.js` stays a list of mounts.

## D-015 `/health` vs `/ready`

- `/health` (liveness) never touches MongoDB: a DB outage should not make an orchestrator
  restart a healthy process. `/ready` (readiness) pings MongoDB with a 2-second timeout and
  returns 503 when it is down, so traffic is drained until it is back.

## D-016 Validation ranges for project settings

- `similarity 0.1–1`, `depth 3–8`, `maxChildren 10–1000`, `retentionDays 1–90`,
  `maskRules ≤ 20`, each regex must compile. These are guard rails against nonsense or
  abusive values, not tuning advice. Unknown keys are rejected (`.strict()`), so a typo like
  `similarty` fails loudly instead of being ignored.

## D-017 Authentication details

- JWT HS256, `sub` = user id, 1-hour lifetime; verification pins `algorithms: ['HS256']`.
- Unknown email and wrong password return the same 401, and the unknown-email path still
  runs a bcrypt compare against a dummy hash, so response time does not reveal whether an
  account exists.
- Password length is capped at 72 characters because bcrypt ignores everything after 72 bytes.
- A malformed project id returns the same 404 as another user's project.

## D-018 Phase 1 dependency versions

- Express 4 and Mongoose 8 as specified (newer majors exist, but the spec is followed).
- `helmet@8`, not 9: helmet 9 requires Node 22, and the project targets Node 20.
- `cross-env` (dev): Jest's ESM mode needs `NODE_OPTIONS`, and `VAR=x cmd` syntax does not
  work in npm scripts on Windows.
- Test DBs: each Jest worker uses `<MONGO_URI_TEST>_<workerId>` and drops it afterwards; the
  test setup always overrides `MONGO_URI`, so tests can never touch the development database.

## D-019 Env variable renamed `MONGO_URL` → `MONGO_URI`

- Matches the Phase 0 plan text and Mongoose's own terminology.

## D-020 Persistence order: templates → events → buckets → project stats

- **Context:** MongoDB runs without a replica set, so there are no transactions: a failure can stop a batch between
  any two writes, and the client is expected to retry.
- **Choice:** write templates first, so every event and bucket refers to a template that
  exists; then events (with deterministic ids when a `batchId` is given, so a retry cannot
  duplicate them); then the minute buckets; then project stats last, because the stats
  returned _before_ the update drive the new-pattern warm-up check.
- **Trade-off:** a retry after a late failure can double-count template and bucket totals.
  Accepted for v1; the fix is a replica set with transactions.

## D-021 Function-length rule: 40 lines for logic, 60 for JSX components

- **Context:** the ~40-line rule is enforced as a lint warning. In React components the
  markup alone takes 30–40 lines of flat, low-complexity code after Prettier wraps props.
- **Choice:** `.jsx` files get a limit of 60; logic is pulled out of components into hooks
  (`useAuthForm`) and small components (`Pager`, `ProjectGrid`, `PreviewResults`).
- **Trade-off:** a looser limit for UI code; server code keeps 40.

## D-022 Chart ranges are presets (`1h`, `6h`, `24h`, `7d`)

- **Choice:** each preset fixes its bucket size (1, 5, 15 min, 2 h), so a chart always has
  60–96 points and the aggregation cost is bounded. Arbitrary `from`/`to` is v2.

## D-023 New-pattern warm-up

- **Context:** on a project's first batches every pattern is "new"; alerting on all of them
  would bury the real signal.
- **Choice:** no `new_template` anomaly while the project has fewer than 500 lines before the
  batch, or for templates first seen within 10 minutes of the project's first event.
- **Trade-off:** a genuinely new pattern in the first 10 minutes is not flagged.

## D-024 Spikes are detected by a job on closed minute buckets

- **Choice:** a 60-second job (with an in-process guard against overlapping runs) evaluates
  only buckets whose minute has ended, within the last 5 minutes, with count ≥ 20. Baseline:
  EWMA over up to 60 previous minutes, zero-filled (D-004). All of count ≥ 3 × mean,
  count > mean + 3σ and count ≥ 20 must hold; then a 15-minute cooldown per template.
  `dedupeKey` (unique per project) makes reruns harmless.
- **Why not on ingest:** a minute that is still filling would be compared while incomplete,
  and spikes would depend on how clients batch their requests.
- **Trade-off:** 1–2 minutes of detection latency.

## D-025 Cross-module hooks instead of direct imports

- **Context:** ingest must trigger new-pattern detection, and the overview must show open
  anomalies, but ingest and templates should not depend on the anomalies module.
- **Choice:** small registries (`onBatchPersisted`, `addOverviewContributor`) backed by
  `Set`s; the anomalies module registers itself from `createApp()`. A `Set` makes repeated
  registration (tests create many apps) harmless.

## D-026 The seed script sends logs through the HTTP API

- **Choice:** `scripts/seed.js` creates the demo user and project directly, then posts the
  generated lines to `/api/v1/ingest` in 2000-line batches, like a real client would.
- **Why:** the demo exercises the real path (auth, parsing, queue, persistence, anomaly
  hooks) and doubles as a throughput check (~18k lines/s locally).
- **Trade-off:** the API must be running before `npm run seed`.

## D-027 Client dependency versions

- `vitest@4` and `jsdom@28`: the newest majors require Node 22; the project targets Node 20.
- `react-is` is a peer of Recharts 3, and `@testing-library/dom` a peer of
  `@testing-library/react@16`; both are listed explicitly so `npm install` resolves them.
- React 18 as specified; React Router 7 and TanStack Query 5 are current and support it.
- No CSS framework: one hand-written `styles.css` with CSS variables keeps the bundle and
  the dependency list small.

## D-028 Trimmed v1 scope

- **Context:** the full plan (Phases 2–10) was larger than the time available.
- **Choice:** v1 ships the complete core loop (mine → ingest → explore → detect → triage)
  with tests; everything else is listed as v2 in the README roadmap.
