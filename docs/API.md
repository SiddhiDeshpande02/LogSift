# API Reference

> Status: **v1 complete.** Legend: ✅ implemented · 🔜 deferred to v2 (see the README
> roadmap).

## Conventions

- Base URL: `http://localhost:4000`
- Dashboard endpoints: `Authorization: Bearer <jwt>`
- Ingest endpoints: `X-API-Key: <project key>`
- Every error has this shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request", "details": [] } }
```

- A project owned by another user returns `404 NOT_FOUND` (never 403), so project ids are
  not enumerable.

## Endpoints

| Status | Method | Path                                        | Auth    | Phase |
| ------ | ------ | ------------------------------------------- | ------- | ----- |
| ✅     | GET    | `/health`, `/ready`                         | none    | 1     |
| ✅     | POST   | `/api/auth/register`                        | none    | 1     |
| ✅     | POST   | `/api/auth/login`                           | none    | 1     |
| ✅     | GET    | `/api/auth/me`                              | JWT     | 1     |
| ✅     | GET    | `/api/projects`                             | JWT     | 1     |
| ✅     | POST   | `/api/projects`                             | JWT     | 1     |
| ✅     | GET    | `/api/projects/:id`                         | JWT     | 1     |
| ✅     | PATCH  | `/api/projects/:id`                         | JWT     | 1     |
| ✅     | DELETE | `/api/projects/:id`                         | JWT     | 1     |
| ✅     | POST   | `/api/projects/:id/rotate-key`              | JWT     | 1     |
| ✅     | POST   | `/api/mine/preview`                         | JWT     | 2     |
| ✅     | POST   | `/api/v1/ingest`                            | API key | 3     |
| 🔜     | POST   | `/api/v1/ingest/file`                       | API key | v2    |
| 🔜     | POST   | `/api/v1/deploys`                           | API key | v2    |
| ✅     | GET    | `/api/projects/:id/templates`               | JWT     | 4     |
| ✅     | GET    | `/api/projects/:id/templates/:tid`          | JWT     | 4     |
| ✅     | GET    | `/api/projects/:id/templates/:tid/timeline` | JWT     | 4     |
| 🔜     | GET    | `/api/projects/:id/templates/:tid/params`   | JWT     | v2    |
| ✅     | GET    | `/api/projects/:id/templates/:tid/events`   | JWT     | 4     |
| 🔜     | GET    | `/api/projects/:id/events`                  | JWT     | v2    |
| ✅     | GET    | `/api/projects/:id/stats/overview`          | JWT     | 4     |
| ✅     | GET    | `/api/projects/:id/anomalies`               | JWT     | 6     |
| ✅     | PATCH  | `/api/projects/:id/anomalies/:aid`          | JWT     | 6     |
| 🔜     | PATCH  | `/api/projects/:id/templates/:tid`          | JWT     | v2    |
| 🔜     | POST   | `/api/projects/:id/templates/merge`         | JWT     | v2    |
| 🔜     | GET    | `/api/projects/:id/compare`                 | JWT     | v2    |
| 🔜     | GET    | `/api/projects/:id/export/templates.csv`    | JWT     | v2    |

## Phase 1 details

### Health

| Endpoint      | 200                                                  | 503                                                        |
| ------------- | ---------------------------------------------------- | ---------------------------------------------------------- |
| `GET /health` | `{ "status": "ok", "uptime": 12 }`                   | never (liveness does not check the DB)                     |
| `GET /ready`  | `{ "status": "ready", "checks": { "mongo": "up" } }` | `{ "status": "not_ready", "checks": { "mongo": "down" } }` |

Every response carries `X-Request-Id` (generated, or echoed if the client sent a valid one).

### Auth

`POST /api/auth/register`: body `{ email, password (8–72 chars), name }`

```json
201 { "user": { "id": "…", "email": "ada@example.com", "name": "Ada", "createdAt": "…" },
      "token": "<jwt, valid 1 hour>" }
```

`POST /api/auth/login`: body `{ email, password }` → `200 { user, token }`

`GET /api/auth/me` → `200 { user }`

| Status | Code                              | When                                   |
| ------ | --------------------------------- | -------------------------------------- |
| 400    | `VALIDATION_ERROR`                | field errors in `details[]`            |
| 401    | `INVALID_CREDENTIALS`             | wrong password _or_ unknown email      |
| 401    | `UNAUTHORIZED`                    | missing `Authorization: Bearer` header |
| 401    | `INVALID_TOKEN` / `TOKEN_EXPIRED` | bad or expired JWT                     |
| 409    | `EMAIL_TAKEN`                     | email already registered               |

Field-level error example:

```json
400 { "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
      "details": [ { "location": "body", "field": "name", "message": "Name is required" },
                   { "location": "body", "field": "settings.depth",
                     "message": "Too big: expected number to be <=8" } ] } }
```

### Projects (all require JWT)

Project shape (the API key hash is never returned):

```json
{
  "id": "…",
  "name": "checkout-service",
  "apiKeyPrefix": "lsk_Vyi1",
  "settings": {
    "similarity": 0.5,
    "depth": 4,
    "maxChildren": 100,
    "retentionDays": 7,
    "redactPII": true,
    "maskRules": []
  },
  "dailyQuota": 5000000,
  "createdAt": "…",
  "updatedAt": "…"
}
```

| Request                                                    | Response                                            |
| ---------------------------------------------------------- | --------------------------------------------------- |
| `GET /api/projects`                                        | `200 { projects: [...] }` (own only)                |
| `POST /api/projects` `{ name, settings? }`                 | `201 { project, apiKey }`: key shown once           |
| `GET /api/projects/:id`                                    | `200 { project }`                                   |
| `PATCH /api/projects/:id` `{ name?, settings? }` (partial) | `200 { project }`                                   |
| `DELETE /api/projects/:id`                                 | `204`                                               |
| `POST /api/projects/:id/rotate-key`                        | `200 { project, apiKey }`: old key dies immediately |

Settings ranges: `similarity 0.1–1`, `depth 3–8`, `maxChildren 10–1000`,
`retentionDays 1–90`, `redactPII` boolean, `maskRules` ≤ 20 of
`{ name, pattern (valid regex), replacement }`. Unknown keys → 400.

Another user's project, or a malformed id → `404 NOT_FOUND`.

### API key authentication (ingest endpoints, Phase 3)

Header `X-API-Key: lsk_<43 base64url chars>`. Missing → `401 MISSING_API_KEY`;
malformed, unknown or rotated → `401 INVALID_API_KEY`.

## Mining preview (Phase 2)

`POST /api/mine/preview` (JWT). Runs the real engine on a throwaway tree; nothing is stored.

```json
{ "lines": ["INFO user 1 logged in", "INFO user 2 logged in"], "settings": { "similarity": 0.5 } }
```

- `lines`: 1–2000 strings, each truncated to 10,000 characters. `settings` (optional) accepts
  `similarity`, `depth`, `maxChildren`, `maskRules` with the project ranges.
- `200`:

```json
{
  "stats": { "lines": 2, "templates": 1, "compressionRatio": 2 },
  "templates": [
    {
      "clusterId": "97fa…",
      "template": "user <NUM> logged in",
      "count": 2,
      "levels": { "info": 2 },
      "sample": "INFO user 1 logged in"
    }
  ],
  "assignments": ["97fa…", "97fa…"]
}
```

`assignments[i]` is the clusterId of line `i` (`null` for a blank line).

## Ingest (Phase 3)

`POST /api/v1/ingest` (`X-API-Key`). JSON or `text/plain`.

```json
{
  "lines": ["2026-12-19T10:00:00Z ERROR payment 42 failed"],
  "batchId": "deploy-7:0001",
  "source": "api"
}
```

- `text/plain`: one line per row (blank rows dropped); `batchId` and `source` come from the
  `X-Batch-Id` and `X-Source` headers.
- Limits: body ≤ 5 MB (`413`), ≤ 5000 lines (`413 TOO_MANY_LINES`), each line truncated to
  10,000 characters. `batchId`: 1–100 of `[A-Za-z0-9_.:-]`.
- A leading timestamp (ISO-8601, or `2026-12-19 10:00:00`; no zone = UTC) and level
  (`ERROR`, `warn`, `[INFO]`, `WARNING:` …) are parsed; only the rest is mined. A line with no
  timestamp, one older than the retention window or more than 24 h in the future gets the
  receipt time (`receiptTimeUsed` counts these).
- `200`:

```json
{
  "accepted": 1,
  "skipped": 0,
  "receiptTimeUsed": 0,
  "templates": 1,
  "newTemplates": 1,
  "batchId": "deploy-7:0001",
  "duplicate": false
}
```

- **Idempotency:** with a `batchId`, resending a finished batch within 24 h returns the
  stored result with `duplicate: true` and writes nothing. Sending it while the first copy
  is still running → `409 BATCH_IN_PROGRESS`. Batches of one project run one at a time.

## Templates, events and overview (Phase 4)

All under `/api/projects/:id` (JWT, own project only). `:tid` is the template's clusterId.

| Request                                                                                 | Response                                                                                                                                                           |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /templates?sort=count\|lastSeen\|firstSeen&order=asc\|desc&level=&q=&page=&limit=` | `{ items, page, limit, total }`; `q` is a literal (escaped) substring match; `limit` ≤ 100, default 20                                                             |
| `GET /templates/:tid`                                                                   | `{ template: { id, text, tokens, count, firstSeen, lastSeen, levelCounts, samples, status, label } }`; unknown → 404                                               |
| `GET /templates/:tid/timeline?range=1h\|6h\|24h\|7d`                                    | `{ range, stepMs, points: [{ t, count }] }`: zero-filled, from minute buckets; steps 1 min (1h), 5 min (6h), 15 min (24h), 2 h (7d)                                |
| `GET /templates/:tid/events?limit=&cursor=`                                             | `{ items: [{ id, ts, level, raw, source, params: [{ position, value }] }], nextCursor }`: newest first, keyset cursor                                              |
| `GET /stats/overview?range=`                                                            | `{ totals: { lines, templates, compressionRatio, errorLines, errorRate, newTemplates24h }, firstEventAt, lastEventAt, volume, topTemplates, anomalies: { open } }` |

## Anomalies (Phase 6)

| Request                                                                              | Response                                                        |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `GET /anomalies?status=open\|acknowledged\|resolved&type=new_template\|spike&limit=` | `{ items, open }`: newest first; `open` is the total open count |
| `PATCH /anomalies/:aid` `{ "status": "acknowledged" }`                               | `{ anomaly }`; unknown id → 404                                 |

Anomaly shape:

```json
{
  "id": "…",
  "type": "spike",
  "templateId": "<clusterId>",
  "detectedAt": "2026-12-19T16:38:00Z",
  "severity": "high",
  "status": "open",
  "details": {
    "template": "payment gateway timeout after <NUM>ms for order <NUM>",
    "bucketStart": "2026-12-19T16:36:00Z",
    "count": 36,
    "baseline": 2.5,
    "ratio": 14.1
  }
}
```

`new_template` details are `{ template, firstSeen, count, levels }`. How and when anomalies
are created: [ARCHITECTURE.md](ARCHITECTURE.md#anomaly-detection).
