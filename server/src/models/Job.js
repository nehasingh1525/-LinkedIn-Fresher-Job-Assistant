import mongoose from 'mongoose';

export const LEGACY_JOB_STATUSES = [
  'New Job',
  'Matched',
  'Ready to Apply',
  'Waiting for Confirmation',
  'Application Submitted',
  'Interview Scheduled',
  'Rejected',
  'Skipped',
  'Selected'
];

const jobSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  visibility: { type: String, enum: ['private', 'discovered'], default: 'private', index: true },
  title: { type: String, required: true, trim: true },
  company: { type: String, default: 'Company not specified', trim: true },
  location: { type: String, default: 'Not specified', trim: true },
  workMode: { type: String, enum: ['remote', 'hybrid', 'onsite', 'unspecified'], default: 'unspecified', index: true },
  employmentType: { type: String, enum: ['full-time', 'internship', 'part-time', 'contract', 'unspecified'], default: 'unspecified', index: true },
  experienceLevel: { type: String, enum: ['fresher', 'entry-level', 'mid', 'senior', 'unspecified'], default: 'unspecified', index: true },
  minExperienceYears: { type: Number, default: null },
  maxExperienceYears: { type: Number, default: null },
  graduationYears: { type: [Number], default: [] },
  salaryMin: { type: Number, default: null },
  salaryMax: { type: Number, default: null },
  salaryCurrency: { type: String, default: '' },
  salaryText: { type: String, default: '' },
  description: { type: String, required: true },
  requiredSkills: { type: [String], default: [] },
  preferredSkills: { type: [String], default: [] },
  source: { type: String, default: 'linkedin_manual', index: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobSource', default: null },
  externalId: { type: String, default: '' },
  sourceUrl: { type: String, default: '' },
  linkedinUrl: { type: String, default: '' },
  fingerprint: { type: String, required: true },
  postedAt: { type: Date, default: Date.now, index: true },
  expiresAt: { type: Date, default: null },
  isExpired: { type: Boolean, default: false, index: true },
  viewCount: { type: Number, default: 0 },
  // Preserved legacy fields for backward compatibility with existing endpoints/UI
  status: { type: String, enum: LEGACY_JOB_STATUSES, default: 'New Job' },
  match: { type: mongoose.Schema.Types.Mixed, default: null },
  preparation: { type: mongoose.Schema.Types.Mixed, default: null },
  submittedConfirmedAt: { type: Date, default: null }
}, { timestamps: true });

jobSchema.index({ owner: 1, fingerprint: 1 }, { unique: true });
jobSchema.index({ title: 'text', company: 'text', location: 'text', description: 'text' });

export const Job = mongoose.models.Job || mongoose.model('Job', jobSchema);
