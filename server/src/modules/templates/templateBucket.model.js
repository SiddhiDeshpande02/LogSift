import mongoose from 'mongoose';

/**
 * Pre-aggregated per-minute counts per template. Written with $inc upserts at ingest, so
 * charts and spike detection read a few hundred small documents instead of raw events.
 */
const bucketSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    clusterId: { type: String, required: true },
    bucketStart: { type: Date, required: true },
    count: { type: Number, default: 0 },
    expireAt: { type: Date, required: true },
  },
  { versionKey: false },
);

bucketSchema.index({ projectId: 1, clusterId: 1, bucketStart: 1 }, { unique: true });
// Project-wide volume chart (overview) ranges over bucketStart without a clusterId.
bucketSchema.index({ projectId: 1, bucketStart: 1 });
// Spike job: "which buckets closed in the last few minutes?" across all projects.
bucketSchema.index({ bucketStart: 1, count: 1 });
bucketSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const TemplateBucket = mongoose.model('TemplateBucket', bucketSchema);
