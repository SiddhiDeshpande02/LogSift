# Architecture

> Status: skeleton (Phase 0). Sections are filled in as each phase lands.

## System overview

```mermaid
flowchart LR
  subgraph Clients
    SVC[Services<br/>X-API-Key]
    UI[React SPA<br/>JWT]
  end

  subgraph API[Express API - single instance]
    MW[middleware<br/>request id, auth, Zod, errors, rate limit]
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
| `server/src/modules/ingest`    | batches, file upload, deploys, tree registry (3)    |
| `server/src/modules/templates` | explorer, detail, timeline, params, merge (4, 7)    |
| `server/src/modules/events`    | event search with cursor pagination (4)             |
| `server/src/modules/anomalies` | new-template and spike anomalies, inbox (6)         |
| `server/src/modules/alerts`    | alert rules and webhook deliveries (7)              |
| `server/src/jobs/`             | periodic spike detection (6)                        |
| `client/src/`                  | api client, pages, components, hooks, lib (5)       |

## Request flow: ingest

_To be written in Phase 3._

## Concurrency model

_To be written in Phase 3 (per-project serialization of tree mutations)._
