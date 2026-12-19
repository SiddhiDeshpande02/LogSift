import mongoose from 'mongoose';

/**
 * Something the team should look at: a pattern never seen before, or a template whose
 * per-minute count spiked. `dedupeKey` is unique per project, so re-running detection
 * (or retrying a batch) can never create the same anomaly twice.
 */
const anomalySchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    type: { type: String, enum: ['new_template', 'spike'], required: true },
    clusterId: { type: String, required: true },
    detectedAt: { type: Date, required: true },
    details: { type: Object, default: {} },
    severity: { type: String, enum: ['low', 'medium', 'high'], required: true },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'resolved'],
      default: 'open',
    },
    dedupeKey: { type: String, required: true },
  },
  { timestamps: true },
);

anomalySchema.index({ projectId: 1, dedupeKey: 1 }, { unique: true });
anomalySchema.index({ projectId: 1, status: 1, detectedAt: -1 });
anomalySchema.index({ projectId: 1, clusterId: 1, type: 1, detectedAt: -1 });

export const Anomaly = mongoose.model('Anomaly', anomalySchema);

/** Public shape of an anomaly. */
export function toPublicAnomaly(a) {
  return {
    id: String(a._id),
    type: a.type,
    templateId: a.clusterId,
    detectedAt: a.detectedAt,
    severity: a.severity,
    status: a.status,
    details: a.details,
  };
}
