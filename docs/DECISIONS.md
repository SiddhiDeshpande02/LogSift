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

## D-005 Multi-line joining heuristic

- **Choice:** a line starting with whitespace, `at `, `Caused by:` or `...` is appended to
  the previous line in the same batch. Works for Java/Node/Python stack traces.
- **Trade-off:** joining does not span batches (see KNOWN_LIMITATIONS.md).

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
