import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/** One mined pattern per (project, clusterId). Counters are maintained with $inc at ingest. */
const templateSchema = new mongoose.Schema(
  {
    projectId: { type: ObjectId, ref: 'Project', required: true },
    clusterId: { type: String, required: true },
    tokens: { type: [String], required: true },
    text: { type: String, required: true },
    count: { type: Number, default: 0 },
    firstSeen: { type: Date, required: true },
    lastSeen: { type: Date, required: true },
    levelCounts: { type: Map, of: Number, default: {} },
    samples: { type: [String], default: [] },
    label: { type: String, default: null },
    status: { type: String, enum: ['active', 'ignored'], default: 'active' },
    mergedInto: { type: String, default: null },
  },
  { timestamps: true },
);

templateSchema.index({ projectId: 1, clusterId: 1 }, { unique: true });
templateSchema.index({ projectId: 1, count: -1 });
templateSchema.index({ projectId: 1, lastSeen: -1 });

export const Template = mongoose.model('Template', templateSchema);
