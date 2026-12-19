# Phase Notes

One section per phase: scope, what was built, how it was verified, open items.

---

## Phase 0: Repository skeleton

**Scope:** folder structure, tooling, environment templates, local MongoDB, CI stub, docs.

**Built**

- npm workspaces (`server`, `client`) with root scripts: `lint`, `format`, `format:check`,
  `test`, `db:up`, `db:down`.
- ESLint 9 flat config enforcing no-console, 40-line functions (warn) and a pure `core/`.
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
