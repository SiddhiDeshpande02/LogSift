import mongoose from 'mongoose';

/** Idempotency record for a client-supplied batchId; removed by TTL after 24 hours. */
const ingestBatchSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    batchId: { type: String, required: true },
    status: { type: String, enum: ['processing', 'done'], default: 'processing' },
    result: { type: Object, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

ingestBatchSchema.index({ projectId: 1, batchId: 1 }, { unique: true });
ingestBatchSchema.index({ createdAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const IngestBatch = mongoose.model('IngestBatch', ingestBatchSchema);
