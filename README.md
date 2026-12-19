# LogSift

**Turn millions of raw log lines into a few hundred patterns, and find out which ones are new
or spiking.**

Small teams drown in logs: search shows lines, not structure, and enterprise tools are
expensive and heavy to set up. LogSift mines log templates with its own Drain-style algorithm,
so 5 million lines become ~143 patterns, and it raises an anomaly when a new pattern appears
or an existing one explodes.

> Status: **v1 complete**: mining, ingestion, explorer, anomaly detection and web UI. See
> [docs/PHASE_NOTES.md](docs/PHASE_NOTES.md) for what was built and verified in each phase.

**New here? Start with the [usage guide](docs/USAGE.md).**

Further reading: [Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) ·
[Design decisions](docs/DECISIONS.md) · [Bug log](docs/BUG_LOG.md) ·
[Build notes per phase](docs/PHASE_NOTES.md)

---

## 2. Features

| ID       | Feature                                                                 | v1  |
| -------- | ----------------------------------------------------------------------- | --- |
| F8       | Accounts, projects, per-project API keys (hashed, shown once)           | ✅  |
| F2       | Token-preserving masking and PII redaction                              | ✅  |
| F3       | Template mining engine (Drain-style parse tree, own implementation)     | ✅  |
| F9       | Playground: paste logs, see templates, nothing stored                   | ✅  |
| F1       | Ingestion: JSON and text/plain, idempotent batches                      | ✅  |
| F7       | Per-project retention via TTL                                           | ✅  |
| F4, F5   | Template explorer (search, filter, sort) and detail (chart, raw events) | ✅  |
| F16      | Project overview: volume, compression, error rate, top templates        | ✅  |
| F10, F12 | New-pattern and spike detection, anomaly inbox (acknowledge / resolve)  | ✅  |

**Roadmap (v2):** event search across templates, parameter distributions, file upload,
multi-line joining (stack traces), deploy markers, alert webhooks, template rename / ignore /
merge, compare windows, CSV export, rate limits and daily quota, benchmark and e2e smoke
scripts, deployment. Later: team roles, live tail, CLI shipper, embedding-based merging,
multi-instance scaling, SSO. The main trade-offs of v1 are a single server instance (see the
concurrency model in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#concurrency-model)) and no
database transactions ([docs/DECISIONS.md](docs/DECISIONS.md), D-020).

## 3. Technologies

- **Server:** Node 20+, Express 4, MongoDB 7, Mongoose 8, Zod, jsonwebtoken, bcryptjs,
  helmet, cors, pino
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

| Path                     | Purpose                                                    |
| ------------------------ | ---------------------------------------------------------- |
| `server/src/core/`       | Pure algorithms: tokenize, mask, parse tree, spike EWMA    |
| `server/src/modules/`    | auth, projects, mine, ingest, templates, events, anomalies |
| `server/src/middleware/` | request id, JWT / API-key auth, validation, errors         |
| `server/src/config/`     | env validation, logger, database                           |
| `server/src/jobs/`       | periodic spike detection                                   |
| `client/src/`            | api, components, pages, hooks, lib                         |
| `docs/`                  | plan, architecture, API, decisions, logs                   |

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

**Quick demo** (three terminals):

```bash
npm run db:up          # 1. MongoDB
npm run dev            # 2. API on http://localhost:4000
npm run dev:client     # 3. UI on http://localhost:5173
npm run seed           # then, in any terminal: demo user, project and ~20k log lines
```

Sign in at http://localhost:5173 as `demo@logsift.local` / `demo-password`. The seed ends
with a burst of one error pattern and a brand-new pattern; within about a minute both appear
in **Anomalies** (the spike job runs every 60 s). `npm run seed -- --lines 100000` seeds more.

| Task                         | Command                                      |
| ---------------------------- | -------------------------------------------- |
| Start / stop MongoDB         | `npm run db:up` / `npm run db:down`          |
| API dev server               | `npm run dev` (http://localhost:4000)        |
| Client dev server            | `npm run dev:client` (http://localhost:5173) |
| Seed demo data (API running) | `npm run seed`                               |
| All tests (needs MongoDB)    | `npm test`                                   |
| Server tests with coverage   | `npm run test:coverage`                      |
| Client tests only            | `npm test -w client`                         |
| Production build of the UI   | `npm run build` (→ `client/dist`)            |
| Lint / format check          | `npm run lint` / `npm run format:check`      |

Send your own logs with the project's API key (Settings shows a ready-to-run command):

```bash
curl -X POST http://localhost:4000/api/v1/ingest \
  -H "X-API-Key: <your key>" -H "Content-Type: text/plain" \
  --data-binary @docs/samples/playground-100.log
```

## 7. Screenshots / demo

**Sign in**

![Sign-in page](docs/screenshots/login.png)

**Project overview:** headline numbers, log volume and the largest templates. Variable parts
of each template are shown as chips (`NUM`, `IP`, `*` …).

![Project overview](docs/screenshots/project-overview.png)

**Playground:** the 100-line sample ([docs/samples/playground-100.log](docs/samples/playground-100.log))
mined into 12 templates, nothing stored.

![Playground](docs/screenshots/playground.png)

**API key, shown once** when a project is created or its key is rotated (key blacked out in
this screenshot).

![API key dialog](docs/screenshots/api-key-dialog.png)

## 8. AI development experience with Code0

_To be written by the author._

## 9. Specific Code0 tasks

_3–5 concrete tasks, to be written by the author._
