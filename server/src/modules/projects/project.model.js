import mongoose from 'mongoose';

const maskRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    pattern: { type: String, required: true },
    replacement: { type: String, required: true },
  },
  { _id: false },
);

/** Mining and retention settings; defaults come from the plan (Section 4). */
const settingsSchema = new mongoose.Schema(
  {
    similarity: { type: Number, default: 0.5 },
    depth: { type: Number, default: 4 },
    maxChildren: { type: Number, default: 100 },
    retentionDays: { type: Number, default: 7 },
    redactPII: { type: Boolean, default: true },
    maskRules: { type: [maskRuleSchema], default: [] },
  },
  { _id: false },
);

const projectSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    apiKeyHash: { type: String, required: true },
    apiKeyPrefix: { type: String, required: true },
    settings: { type: settingsSchema, default: () => ({}) },
    // Enforcement is a v2 feature; the field exists now so v2 needs no migration.
    dailyQuota: { type: Number, default: 1_000_000 },
    // Maintained at ingest; used for the overview and the new-pattern warm-up rule.
    stats: {
      totalLines: { type: Number, default: 0 },
      // No default: unset until the first event (see the pipeline update in ingest.service).
      firstEventAt: { type: Date },
      lastEventAt: { type: Date },
    },
  },
  { timestamps: true },
);

projectSchema.index({ ownerId: 1, createdAt: -1 });
projectSchema.index({ apiKeyHash: 1 }, { unique: true });

export const Project = mongoose.model('Project', projectSchema);

/**
 * Public shape of a project. apiKeyHash is never exposed; the prefix identifies the key.
 * @param {any} project a Project document or lean object
 */
export function toPublicProject(project) {
  return {
    id: String(project._id),
    name: project.name,
    apiKeyPrefix: project.apiKeyPrefix,
    settings: project.settings,
    dailyQuota: project.dailyQuota,
    stats: {
      totalLines: project.stats?.totalLines ?? 0,
      firstEventAt: project.stats?.firstEventAt ?? null,
      lastEventAt: project.stats?.lastEventAt ?? null,
    },
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}
