import mongoose from 'mongoose';

/**
 * One stored log line. `raw` is PII-redacted when the project asks for it. Parameters are
 * not stored: they are computed on read from raw (after `offset` leading tokens) and the
 * current template. `expireAt` gives each project its own retention (TTL index, 0 seconds).
 */
const logEventSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    clusterId: { type: String, required: true },
    ts: { type: Date, required: true },
    level: { type: String, required: true },
    raw: { type: String, required: true },
    offset: { type: Number, default: 0 },
    source: { type: String, default: null },
    expireAt: { type: Date, required: true },
  },
  { versionKey: false },
);

logEventSchema.index({ projectId: 1, ts: -1 });
logEventSchema.index({ projectId: 1, clusterId: 1, ts: -1 });
logEventSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const LogEvent = mongoose.model('LogEvent', logEventSchema);
