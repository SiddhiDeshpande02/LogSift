# API Reference

> Status: planned contract (Phase 0). Each endpoint is documented with request/response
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
| ⏳     | GET    | `/health`, `/ready`                         | none    | 1     |
| ⏳     | POST   | `/api/auth/register`                        | none    | 1     |
| ⏳     | POST   | `/api/auth/login`                           | none    | 1     |
| ⏳     | GET    | `/api/auth/me`                              | JWT     | 1     |
| ⏳     | GET    | `/api/projects`                             | JWT     | 1     |
| ⏳     | POST   | `/api/projects`                             | JWT     | 1     |
| ⏳     | GET    | `/api/projects/:id`                         | JWT     | 1     |
| ⏳     | PATCH  | `/api/projects/:id`                         | JWT     | 1     |
| ⏳     | DELETE | `/api/projects/:id`                         | JWT     | 1     |
| ⏳     | POST   | `/api/projects/:id/rotate-key`              | JWT     | 1     |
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
