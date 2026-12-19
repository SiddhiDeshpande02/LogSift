# How to use LogSift

LogSift groups raw log lines into **templates** (patterns such as
`user <NUM> logged in from <IP>`) and raises an **anomaly** when a new pattern appears or an
existing one suddenly spikes. This guide walks through the app from first start to triage.

Setup (Node, Docker, `npm install`, `.env`) is in the [README](../README.md#5-setup-and-installation).

---

## 1. Start the app

Run each in its own terminal, from the repo root:

```bash
npm run db:up        # MongoDB in Docker
npm run dev          # API  → http://localhost:4000
npm run dev:client   # UI   → http://localhost:5173
```

Open http://localhost:5173.

## 2. Sign in

- **Fastest:** with the API running, run `npm run seed`. It creates a demo account
  (`demo@logsift.local` / `demo-password`) and a project `demo-service` with about 20,000
  log lines from the last two hours, and prints that project's API key. Running it again
  recreates the demo project from scratch.
- **Or** click **Create one** on the sign-in page and register (password: 8+ characters).

## 3. Create a project and get its API key

A project is one service or app whose logs you send. On **Projects**, type a name and click
**Create project**. A dialog shows the project's **API key** and a ready-to-run command.

> Copy the key now. LogSift stores only a hash of it, so it is never shown again. If you
> lose it, open the project's **Settings → Rotate key** to get a new one (the old key stops
> working immediately).

## 4. Send logs

Logs are sent to `POST /api/v1/ingest` with the header `X-API-Key`. Up to 5,000 lines (5 MB)
per request. A leading timestamp and level (`2026-12-19T10:00:00Z ERROR …`) are recognised
automatically; lines without one get the time they were received.

**Plain text, one line per row** (Git Bash, macOS, Linux):

```bash
curl -X POST http://localhost:4000/api/v1/ingest \
  -H "X-API-Key: lsk_YOUR_KEY" \
  -H "Content-Type: text/plain" \
  --data-binary @docs/samples/playground-100.log
```

**JSON:**

```bash
curl -X POST http://localhost:4000/api/v1/ingest \
  -H "X-API-Key: lsk_YOUR_KEY" -H "Content-Type: application/json" \
  -d '{"lines":["ERROR db timeout after 3000ms on shard 4","ERROR db timeout after 120ms on shard 9"]}'
```

**Windows PowerShell:** write `curl.exe`, not `curl` (in PowerShell `curl` is a different
command), and put the whole command on one line:

```powershell
curl.exe -X POST http://localhost:4000/api/v1/ingest -H "X-API-Key: lsk_YOUR_KEY" -H "Content-Type: text/plain" --data-binary "@docs/samples/playground-100.log"
```

A successful reply looks like `{"accepted":100,"skipped":0,"templates":12,"newTemplates":12,…}`.

**Safe retries:** add a batch id (`-H "X-Batch-Id: batch-001"` for text, or `"batchId"` in
JSON). If the same batch is sent again within 24 hours, LogSift answers with the first result
and `"duplicate":true` and stores nothing twice.

## 5. Explore the results

Open the project. The tabs refresh by themselves every 10 seconds.

| Tab                 | What it shows                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**        | Total lines, number of templates, compression (lines per template), error rate, open anomalies; a volume chart; the 10 largest templates. |
| **Templates**       | Every pattern. Search the text, filter by level, click **Count / Last seen / First seen** to sort, page with **Previous / Next**.         |
| **Template detail** | Click any template: its counts, a chart over time, and the most recent raw lines with the varying values highlighted.                     |
| **Anomalies**       | New patterns and spikes (see below).                                                                                                      |
| **Settings**        | Project name, mining settings, API key rotation, project deletion.                                                                        |

How to read a template: plain words are fixed text; coloured chips are values that vary.
`NUM`, `IP`, `EMAIL`, `UUID`, `HEX`, `CARD`, `TS` are recognised kinds of value; `*` means
"different words appeared here".

Charts have a range switch: **1h, 6h, 24h, 7d**.

## 6. Anomalies

| Type            | Raised when                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **New pattern** | A batch creates a template that did not exist before. Not raised while a project is new (its first 500 lines, or first 10 minutes of logs).  |
| **Spike**       | In one minute a template has at least 20 lines, at least 3× its recent average, and far outside its normal variation. Checked once a minute. |

Severity is **high** for error-level patterns or very large spikes, otherwise medium or low.

Triage with the buttons on each item: **Acknowledge** (seen, working on it), **Resolve**
(done), **Reopen**. The filter at the top switches between Open, Acknowledged, Resolved and
All; the Anomalies tab shows the number still open.

> With the demo seed, about a minute after seeding you should see one **spike**
> ("payment gateway timeout") and one **new pattern** ("cache eviction storm"). Keep the API
> running: the spike check only runs while the server is up and looks at the last 5 minutes.

## 7. Playground

**Playground** (top bar) lets you paste logs and see the templates instantly. Nothing is
stored, and no project or API key is needed.

Try it with the sample file [`docs/samples/playground-100.log`](samples/playground-100.log)
(100 lines from 12 patterns): open it, copy everything, paste it into the box, click
**Mine templates**. At similarity 0.50 you should get **12 templates** (compression 8.3×),
for example:

| Lines | Template                                                      |
| ----- | ------------------------------------------------------------- |
| 20    | `user <NUM> logged in from <IP>`                              |
| 10    | `order <NUM> shipped to <*> via <*>`                          |
| 8     | `sent password reset email to <EMAIL>`                        |
| 8     | `cache hit for key session:<HEX> in <NUM>ms`                  |
| 6     | `slow query took <NUM>ms: SELECT * FROM <*> WHERE id = <NUM>` |
| 2     | `card <CARD> rejected for customer chen`                      |

Then move the **Similarity** slider and mine again: a higher value (e.g. 0.90) is stricter
and splits patterns apart; a lower one (e.g. 0.20) merges more aggressively.

## 8. Settings explained

| Setting               | Meaning                                                                                  | Default |
| --------------------- | ---------------------------------------------------------------------------------------- | ------- |
| Similarity threshold  | How alike a line must be to join a template (0.1–1). Higher → more, finer templates.     | 0.5     |
| Tree depth            | How many leading words are used to narrow the search (depth − 2). Rarely needs changing. | 4       |
| Max children per node | Safety limit on tree width; extra branches share a wildcard branch.                      | 100     |
| Retention (days)      | How long raw lines and chart data are kept (1–90). Applies to newly received logs.       | 7       |
| Redact PII            | Replace emails, card numbers and IP addresses in stored lines before saving.             | on      |

Changing mining settings affects newly received lines; existing templates are kept.

## 9. Troubleshooting

| Symptom                                     | Cause and fix                                                                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| "API unreachable" in the UI                 | The API is not running: `npm run dev`, then click **Retry**.                                                                           |
| API exits at start with a list of variables | `.env` is missing or invalid: copy `.env.example` to `.env` and set `JWT_SECRET` (32+ characters).                                     |
| `/ready` returns 503, pages fail            | MongoDB is down: `npm run db:up` (Docker Desktop must be running).                                                                     |
| `401 MISSING_API_KEY` / `INVALID_API_KEY`   | Header missing, key mistyped, or the key was rotated. Rotate in Settings for a fresh key.                                              |
| `413 TOO_MANY_LINES` or payload too large   | More than 5,000 lines or 5 MB in one request: split it into several requests.                                                          |
| `409 BATCH_IN_PROGRESS`                     | The same batch id is still being processed. Wait a moment and resend.                                                                  |
| Signed out unexpectedly                     | Sessions last 1 hour. Sign in again.                                                                                                   |
| No anomalies after seeding                  | Wait about a minute with the API running. Spikes are only checked for the last 5 minutes; re-run the seed if too much time has passed. |
| PowerShell: "A parameter cannot be found…"  | Use `curl.exe` instead of `curl`.                                                                                                      |

## 10. Stop

Press Ctrl+C in the API and UI terminals, then `npm run db:down` to stop MongoDB. Data is
kept in the Docker volume for next time.
