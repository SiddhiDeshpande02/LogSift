# Architecture

> Status: v1. Modules marked (v2) in the map are planned, not built.

## System overview

```mermaid
flowchart LR
  subgraph Clients
    SVC[Services<br/>X-API-Key]
    UI[React SPA<br/>JWT]
  end

  subgraph API[Express API - single instance]
    MW[middleware<br/>request id, auth, Zod, errors]
    ING[ingest module]
    MINE[(core: Drain tree<br/>per project, in memory)]
    QRY[templates / events / stats]
    ANOM[anomalies + jobs]
  end

  DB[(MongoDB 7)]

  SVC -->|POST /api/v1/ingest| MW --> ING --> MINE
  ING -->|LogEvent, TemplateBucket $inc, Template upsert| DB
  UI -->|/api/projects/...| MW --> QRY --> DB
  ANOM -->|reads buckets, writes Anomaly| DB
```

## Layers

| Layer      | Responsibility                                   | May import                      |
| ---------- | ------------------------------------------------ | ------------------------------- |
| route      | URL + method → middleware chain → controller     | controller, middleware          |
| controller | parse validated input, call service, send result | service                         |
| service    | business logic, orchestration                    | model, core, other services     |
| model      | Mongoose schema and indexes                      | mongoose                        |
| core       | pure algorithms (mask, tree, spike detection)    | nothing framework / I/O related |

## Module map

| Path                           | Purpose (phase)                                     |
| ------------------------------ | --------------------------------------------------- |
| `server/src/config/`           | env validation (Zod), logger, DB connection (1)     |
| `server/src/middleware/`       | request id, JWT/API-key auth, validate, errors (1)  |
| `server/src/core/`             | tokenizer, masker, Drain tree, params, spike (2, 6) |
| `server/src/modules/auth`      | register, login, me (1)                             |
| `server/src/modules/projects`  | project CRUD, API keys, settings (1)                |
| `server/src/modules/mine`      | playground preview, nothing stored (2)              |
| `server/src/modules/ingest`    | batches, idempotency, queue, miner cache (3)        |
| `server/src/modules/templates` | explorer, detail, timeline, overview (4)            |
| `server/src/modules/events`    | per-template events, cursor pagination (4)          |
| `server/src/modules/anomalies` | new-template and spike anomalies, inbox (6)         |
| `server/src/modules/alerts`    | alert rules and webhook deliveries (v2)             |
| `server/src/jobs/`             | periodic spike detection (6)                        |
| `client/src/`                  | api client, pages, components, hooks, lib (5)       |

## Request flow: ingest

```mermaid
sequenceDiagram
  participant S as Service
  participant A as API (ingest)
  participant Q as project queue
  participant M as miner cache
  participant D as MongoDB
  S->>A: POST /api/v1/ingest (X-API-Key, lines, batchId?)
  A->>A: requireApiKey → normaliseBody → Zod
  A->>Q: runExclusive(projectId)
  Q->>D: claim IngestBatch (processing) / return stored result if done
  Q->>M: getMiner(project) (rebuild from Template docs if not cached)
  Q->>Q: prepareBatch: parseLine → mask → tree insert → events + per-cluster minute counts
  Q->>D: 1. Template bulkWrite upsert ($inc, $min, $max, $push $slice)
  Q->>D: 2. LogEvent insertMany (deterministic _id from batchId)
  Q->>D: 3. TemplateBucket $inc upsert (one per cluster per minute)
  Q->>D: 4. Project stats (pipeline update, returns stats before)
  Q->>D: IngestBatch → done (result stored 24 h)
  Q-->>A: onBatchPersisted hooks (new-template anomalies)
  A-->>S: 200 { accepted, templates, newTemplates, … }
```

- Mining is entirely in memory and synchronous; MongoDB only sees aggregated writes: one
  upsert per touched template and one `$inc` per template-minute, plus the raw events.
- The persistence order is chosen so that a crash leaves a state that is safe to retry
  (D-020). On any error the cached tree is evicted (it may be ahead of the database) and the
  batch claim is released, so the client can retry the same `batchId`.
- Charts never scan raw events: timelines and the overview read the minute buckets.

## Concurrency model

- **One mutator per project.** `projectQueue.runExclusive(projectId, fn)` chains each
  project's batches on a promise, so the tree for a project is never mutated by two requests
  at once. Different projects run in parallel.
- **Miner cache.** One `TemplateMiner` per project in a `Map`, keyed with the mining
  settings; a settings change rebuilds it. A tree idle for 30 minutes is evicted by a timer
  and rebuilt lazily from its `Template` documents on the next batch.
- **Single instance.** Both structures are process-local, so v1 runs as one server process.
  Scaling out would need sticky routing by project or a shared store for the trees.

## Anomaly detection

| Type           | When it runs                                        | Rule                                                                                                                                                                                                                                                       |
| -------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new_template` | right after a batch is persisted (hook)             | a template created by this batch, unless the project is warming up: < 500 lines before the batch, or < 10 min after its first event                                                                                                                        |
| `spike`        | `jobs/spikeJob.js` every 60 s (no overlapping runs) | each **closed** minute bucket of the last 5 minutes with count ≥ 20 is compared with the EWMA (α 0.3) of up to 60 previous minutes (zero-filled, ≥ 10 needed): spike if count ≥ 3 × mean **and** count > mean + 3σ; then a 15-minute cooldown per template |

- Every anomaly has a unique `dedupeKey` (`new:<cluster>`, `spike:<cluster>:<minute>`), so a
  rerun of the job or a retried batch cannot create duplicates.
- Severity: `new_template` is `high` with any error/fatal line, `medium` with warn, else
  `low`. `spike` is `high` for ratio ≥ 10, a spike from silence or an error template, else
  `medium`.
- The anomalies module registers its hooks (batch-persisted, overview contributor) at app
  start, so ingest and templates do not import it.

## Web client

- `api/client.js` is the only `fetch` caller: base URL, bearer token, and one `ApiError`
  type for every failure (network errors included). A 401 with a stored token clears the
  session app-wide.
- TanStack Query owns server state; live screens (overview, templates, anomalies) poll every
  10 s. There is no other global store: the auth user lives in `AuthProvider`.
- Routes: `/login`, `/register`, then under `RequireAuth`: `/projects`, `/playground`,
  `/projects/:id` (overview) and `/projects/:id/{templates, templates/:tid, anomalies,
settings}`.
