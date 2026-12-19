# Known Limitations (v1)

These are deliberate scope cuts or known trade-offs, stated openly.

1. **Single instance.** The in-memory template tree assumes one server process. Scaling out
   needs sticky routing by project or a shared store for the tree.
2. **No transactions.** MongoDB runs without a replica set, so a failed batch can leave
   partial writes. A retry with the same `batchId` avoids duplicate events but may
   double-count template totals.
3. **Retention changes are not retroactive.** Changing `retentionDays` does not rewrite the
   `expireAt` of existing events and buckets; it applies to newly ingested data.
4. **Multi-line joining works within a batch only.** A stack trace split across two ingest
   requests becomes separate events.
5. **Similarity is a heuristic.** The threshold can over-merge or under-merge templates. It is
   tunable per project (`settings.similarity`), and templates can be merged manually (Phase 7).
6. **JWT in localStorage.** The web client keeps its token in `localStorage`; an XSS bug could
   read it. httpOnly cookies with CSRF protection are on the roadmap.
7. **In-memory rate limiting.** `express-rate-limit` counters live in process memory and reset
   on restart (consistent with the single-instance limitation).
8. **Not in v1:** teams and roles, billing, SSO, live tail, a log-shipping agent or CLI, audit
   log, embedding-based template merging, multi-instance clustering.
