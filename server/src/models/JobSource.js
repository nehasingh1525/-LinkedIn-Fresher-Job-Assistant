import mongoose from 'mongoose';

const jobSourceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  providerType: {
    type: String,
    enum: ['manual_linkedin', 'remotive', 'arbeitnow', 'adzuna', 'greenhouse', 'lever', 'rss', 'custom_api'],
    required: true
  },
  isEnabled: { type: Boolean, default: true },
  requiresCredentials: { type: Boolean, default: false },
  config: {
    boardToken: { type: String, default: '' },
    feedUrl: { type: String, default: '' },
    country: { type: String, default: 'in' },
    defaultQuery: { type: String, default: 'software engineer' }
  },
  lastSyncedAt: { type: Date, default: null },
  lastSyncStatus: { type: String, enum: ['never', 'success', 'failed', 'skipped'], default: 'never' },
  jobsIngestedCount: { type: Number, default: 0 },
  errorMessage: { type: String, default: '' }
}, { timestamps: true });

export const JobSource = mongoose.models.JobSource || mongoose.model('JobSource', jobSourceSchema);
