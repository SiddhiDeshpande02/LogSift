# Known Limitations (v1)

These are deliberate scope cuts or known trade-offs, stated openly.

## Design trade-offs

1. **Single instance.** The in-memory template tree and the per-project queue assume one
   server process. Scaling out needs sticky routing by project or a shared store for the tree.
2. **No transactions.** MongoDB runs without a replica set, so a batch that fails halfway can
   leave partial writes. The persistence order (D-020) keeps this safe to retry: events of a
   batch with a `batchId` have deterministic ids and are not duplicated, but template totals
   written before the failure may be counted twice.
3. **A crash mid-batch blocks that `batchId` for 24 h.** On a normal error the batch claim is
   released, but if the process dies while a batch is `processing`, retries of the same
   `batchId` get `409 BATCH_IN_PROGRESS` until the claim's TTL expires. Sending it with a new
   `batchId` works.
4. **Rebuilt trees can route differently.** After a restart the tree is rebuilt from stored
   templates. Templates are re-inserted in a fixed order, so once a node has overflowed
   `maxChildren`, a template may sit under the wildcard child instead of its original branch.
   Matching still finds it in most cases; in rare cases a near-duplicate template is created.
5. **Retention changes are not retroactive.** Changing `retentionDays` does not rewrite the
   `expireAt` of existing events and buckets; it applies to newly ingested data.
6. **Similarity is a heuristic.** The threshold can over-merge or under-merge templates. It is
   tunable per project (`settings.similarity`); manual merge is a v2 feature.
7. **Custom mask rules are trusted regexes.** A project owner can write a slow
   (catastrophically backtracking) pattern; it is validated for syntax only. It only affects
   that owner's own project, but it blocks the event loop while it runs.
8. **Time ranges are presets.** Charts accept `1h`, `6h`, `24h`, `7d`, not arbitrary
   `from`/`to`.
9. **JWT in localStorage.** The web client keeps its token in `localStorage`; an XSS bug could
   read it. httpOnly cookies with CSRF protection are on the roadmap (D-010).
10. **Anomaly detection latency.** Spikes are checked once a minute on closed minute buckets,
    so a burst shows up 1–2 minutes after it starts.

## Not in v1 (planned for v2)

- Event search across templates, parameter-value distribution, file upload, multi-line
  joining (stack traces), per-line rejection reasons.
- Deploy markers, alert webhooks, template rename/ignore/merge, compare windows, CSV export.
- Rate limits and daily quota enforcement (the `dailyQuota` field exists but is not checked).
- Benchmark and end-to-end smoke scripts, deployment.

## Out of scope

Teams and roles, billing, SSO, live tail, a log-shipping agent or CLI, audit log,
embedding-based template merging, multi-instance clustering.
