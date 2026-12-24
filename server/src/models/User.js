import mongoose from 'mongoose';

export const DEFAULT_MATCH_WEIGHTS = {
  technicalSkills: 30,
  education: 15,
  experience: 15,
  projects: 15,
  jobRoleRelevance: 10,
  location: 5,
  graduationYear: 5,
  resumeRelevance: 5
};

const sessionRecordSchema = new mongoose.Schema({
  tokenId: { type: String, required: true },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null }
}, { _id: false });

const profileSnapshotSchema = new mongoose.Schema({
  fullName: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  college: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  graduationYear: { type: String, default: '' },
  score: { type: String, default: '' },
  technicalSkills: { type: String, default: '' },
  programmingLanguages: { type: String, default: '' },
  projects: { type: String, default: '' },
  preferredRoles: { type: String, default: '' },
  preferredLocations: { type: String, default: '' },
  expectedSalary: { type: String, default: '' },
  resumeName: { type: String, default: '' },
  resumeData: { type: Buffer, default: null },
  resumeText: { type: String, default: '' }
}, { _id: false });

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['candidate', 'admin'], default: 'candidate', index: true },
  isActive: { type: Boolean, default: true, index: true },
  emailVerified: { type: Boolean, default: false },
  verificationTokenHash: { type: String, default: null },
  verificationExpiresAt: { type: Date, default: null },
  resetTokenHash: { type: String, default: null },
  resetExpiresAt: { type: Date, default: null },
  sessions: { type: [sessionRecordSchema], default: [] },
  matchingWeights: {
    technicalSkills: { type: Number, default: DEFAULT_MATCH_WEIGHTS.technicalSkills },
    education: { type: Number, default: DEFAULT_MATCH_WEIGHTS.education },
    experience: { type: Number, default: DEFAULT_MATCH_WEIGHTS.experience },
    projects: { type: Number, default: DEFAULT_MATCH_WEIGHTS.projects },
    jobRoleRelevance: { type: Number, default: DEFAULT_MATCH_WEIGHTS.jobRoleRelevance },
    location: { type: Number, default: DEFAULT_MATCH_WEIGHTS.location },
    graduationYear: { type: Number, default: DEFAULT_MATCH_WEIGHTS.graduationYear },
    resumeRelevance: { type: Number, default: DEFAULT_MATCH_WEIGHTS.resumeRelevance }
  },
  notificationPreferences: {
    inApp: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
    newJobs: { type: Boolean, default: true },
    interviews: { type: Boolean, default: true },
    followUps: { type: Boolean, default: true },
    learning: { type: Boolean, default: true }
  },
  lastActiveAt: { type: Date, default: Date.now },
  // Preserved embedded profile subdocument for backward compatibility
  profile: { type: profileSnapshotSchema, default: () => ({}) }
}, { timestamps: true });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
