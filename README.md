# LogSift

**Turn millions of raw log lines into a few hundred patterns, and find out which ones are new
or spiking.**

Small teams drown in logs: search shows lines, not structure, and enterprise tools are
expensive and heavy to set up. LogSift mines log templates with its own Drain-style algorithm,
so 5 million lines become ~143 patterns, and it raises an anomaly when a new pattern appears
or an existing one explodes.

> Status: **Phase 1, auth and projects.** See [docs/PLAN.md](docs/PLAN.md) for the phase map
> and [docs/PHASE_NOTES.md](docs/PHASE_NOTES.md) for progress.

Further reading: [Algorithm](docs/ALGORITHM.md) · [Design decisions](docs/DECISIONS.md) ·
[Known limitations](docs/KNOWN_LIMITATIONS.md) · [Architecture](docs/ARCHITECTURE.md) ·
[API](docs/API.md)

---

## 2. Features

| ID           | Feature                                                          | Status |
| ------------ | ---------------------------------------------------------------- | ------ |
| F8           | Accounts, projects, per-project API keys                         | ✅     |
| F2           | Token-preserving masking and PII redaction                       | ⏳     |
| F3           | Template mining engine (Drain-style parse tree)                  | ⏳     |
| F9           | Playground: paste logs, see templates, nothing stored            | ⏳     |
| F1           | Ingestion: JSON, text/plain, file upload, idempotent batches     | ⏳     |
| F7           | Per-project retention via TTL                                    | ⏳     |
| F4–F6, F16   | Template explorer, detail, event search, overview                | ⏳     |
| F10–F12      | New-pattern detection, deploy markers, spikes, anomaly inbox     | ⏳     |
| F13–F15, F17 | Alert webhooks, template management, compare windows, CSV export | ⏳     |
| F18          | Rate limits and daily quota                                      | ⏳     |

**Roadmap (not in v1):** audit log, team roles, live tail, CLI shipper, embedding-based
template merging, multi-instance scaling, billing, SSO.

## 3. Technologies

- **Server:** Node 20+, Express 4, MongoDB 7, Mongoose 8, Zod, jsonwebtoken, bcryptjs,
  helmet, cors, express-rate-limit, multer, pino
- **Client:** React 18, Vite, React Router, TanStack Query, Recharts
- **Testing:** Jest, Supertest, Vitest, React Testing Library
- **Tooling:** npm workspaces, ESLint, Prettier, Docker Compose, GitHub Actions

## 4. Architecture

```mermaid
flowchart LR
  SVC[Services] -->|X-API-Key| API
  UI[React SPA] -->|JWT| API
  API[Express API<br/>routes → controllers → services → models] --> CORE[core/<br/>pure mining + spike detection]
  API --> DB[(MongoDB 7)]
```

| Path                     | Purpose                                                      |
| ------------------------ | ------------------------------------------------------------ |
| `server/src/core/`       | Pure algorithms: tokenize, mask, parse tree, spike EWMA      |
| `server/src/modules/`    | auth, projects, ingest, templates, events, anomalies, alerts |
| `server/src/middleware/` | request id, auth, validation, errors, rate limits            |
| `server/src/config/`     | env validation, logger, database                             |
| `server/src/jobs/`       | periodic spike detection                                     |
| `client/src/`            | api, components, pages, hooks, lib                           |
| `docs/`                  | plan, architecture, API, decisions, logs                     |

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 5. Setup and installation

**Prerequisites:** Node.js ≥ 20.19, npm ≥ 10, Docker Desktop.

```bash
git clone <repo-url> logsift && cd logsift
npm install                      # installs root, server and client workspaces
cp .env.example .env             # then set JWT_SECRET
cp client/.env.example client/.env
npm run db:up                    # MongoDB 7 on 127.0.0.1:27017
```

## 6. How to run

| Task                  | Command                                 |
| --------------------- | --------------------------------------- |
| Start MongoDB         | `npm run db:up`                         |
| Stop MongoDB          | `npm run db:down`                       |
| Lint / format check   | `npm run lint` / `npm run format:check` |
| Tests (needs MongoDB) | `npm test`                              |
| Tests with coverage   | `npm run test:coverage`                 |
| API dev server        | `npm run dev` (http://localhost:4000)   |
| Seed demo data        | `npm run seed`                          |
| Client dev server     | _Phase 5_                               |

## 7. Screenshots / demo

_Added in Phase 5_ (`docs/screenshots/`).

## 8. AI development experience with Code0

_To be written by the author._ Log: [docs/CODE0_LOG.md](docs/CODE0_LOG.md).

## 9. Specific Code0 tasks

_3–5 concrete tasks, to be written by the author._
