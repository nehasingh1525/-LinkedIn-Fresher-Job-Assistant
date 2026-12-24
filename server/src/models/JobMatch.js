import mongoose from 'mongoose';

const jobMatchSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  overallScore: { type: Number, required: true, min: 0, max: 100 },
  eligibilityStatus: {
    type: String,
    enum: ['Eligible', 'Potentially Eligible', 'Not Eligible', 'Insufficient Information'],
    required: true
  },
  weightsUsed: { type: mongoose.Schema.Types.Mixed, default: {} },
  breakdown: { type: mongoose.Schema.Types.Mixed, default: {} },
  requiredSkills: { type: [String], default: [] },
  preferredSkills: { type: [String], default: [] },
  matchedSkills: { type: [String], default: [] },
  missingSkills: { type: [String], default: [] },
  transferableSkills: { type: [String], default: [] },
  educationCheck: { type: mongoose.Schema.Types.Mixed, default: {} },
  degreeCheck: { type: mongoose.Schema.Types.Mixed, default: {} },
  graduationYearCheck: { type: mongoose.Schema.Types.Mixed, default: {} },
  experienceCheck: { type: mongoose.Schema.Types.Mixed, default: {} },
  locationCheck: { type: mongoose.Schema.Types.Mixed, default: {} },
  projectRelevance: { type: mongoose.Schema.Types.Mixed, default: {} },
  semanticAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  strengths: { type: [String], default: [] },
  weaknesses: { type: [String], default: [] },
  improvementSuggestions: { type: [String], default: [] },
  recommendedResources: { type: [mongoose.Schema.Types.Mixed], default: [] },
  reasons: { type: [String], default: [] },
  computedAt: { type: Date, default: Date.now }
}, { timestamps: true });

jobMatchSchema.index({ userId: 1, jobId: 1 }, { unique: true });

export const JobMatch = mongoose.models.JobMatch || mongoose.model('JobMatch', jobMatchSchema);
