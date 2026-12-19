# API Reference

> Status: Phase 1 endpoints implemented. Each endpoint is documented with request/response
> examples when its phase is implemented. Legend: ✅ implemented · ⏳ planned.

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
| ⏳     | POST   | `/api/mine/preview`                         | JWT     | 2     |
| ⏳     | POST   | `/api/v1/ingest`                            | API key | 3     |
| ⏳     | POST   | `/api/v1/ingest/file`                       | API key | 3     |
| ⏳     | POST   | `/api/v1/deploys`                           | API key | 3/6   |
| ⏳     | GET    | `/api/projects/:id/templates`               | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/templates/:tid`          | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/templates/:tid/timeline` | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/templates/:tid/params`   | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/templates/:tid/events`   | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/events`                  | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/stats/overview`          | JWT     | 4     |
| ⏳     | GET    | `/api/projects/:id/anomalies`               | JWT     | 6     |
| ⏳     | PATCH  | `/api/projects/:id/anomalies/:aid`          | JWT     | 6     |
| ⏳     | PATCH  | `/api/projects/:id/templates/:tid`          | JWT     | 7     |
| ⏳     | POST   | `/api/projects/:id/templates/merge`         | JWT     | 7     |
| ⏳     | GET    | `/api/projects/:id/compare`                 | JWT     | 7     |
| ⏳     | GET    | `/api/projects/:id/export/templates.csv`    | JWT     | 7     |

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
