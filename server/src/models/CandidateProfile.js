import mongoose from 'mongoose';

const educationItemSchema = new mongoose.Schema({
  institution: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  graduationYear: { type: Number, default: null },
  score: { type: String, default: '' },
  isCurrent: { type: Boolean, default: false }
}, { _id: false });

const projectItemSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  technologies: { type: [String], default: [] },
  highlights: { type: [String], default: [] },
  url: { type: String, default: '' }
}, { _id: false });

const experienceItemSchema = new mongoose.Schema({
  company: { type: String, required: true },
  role: { type: String, required: true },
  employmentType: { type: String, default: 'internship' },
  startDate: { type: String, default: '' },
  endDate: { type: String, default: '' },
  isCurrent: { type: Boolean, default: false },
  highlights: { type: [String], default: [] }
}, { _id: false });

const candidateProfileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  candidateType: { type: String, enum: ['fresher', 'student', 'graduate', 'experienced'], default: 'fresher' },
  fullName: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  currentLocation: { type: String, default: '' },
  headline: { type: String, default: '' },
  summary: { type: String, default: '' },
  linkedinUrl: { type: String, default: '' },
  githubUrl: { type: String, default: '' },
  portfolioUrl: { type: String, default: '' },
  college: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  graduationYear: { type: String, default: '' },
  score: { type: String, default: '' },
  educationHistory: { type: [educationItemSchema], default: [] },
  technicalSkills: { type: String, default: '' },
  programmingLanguages: { type: String, default: '' },
  softSkills: { type: String, default: '' },
  certifications: { type: [String], default: [] },
  projects: { type: String, default: '' },
  structuredProjects: { type: [projectItemSchema], default: [] },
  yearsOfExperience: { type: Number, default: 0, min: 0, max: 50 },
  workHistory: { type: [experienceItemSchema], default: [] },
  preferredRoles: { type: String, default: '' },
  preferredLocations: { type: String, default: '' },
  employmentPreferences: { type: [String], default: ['full-time', 'internship'] },
  workModePreferences: { type: [String], default: ['remote', 'hybrid', 'onsite'] },
  expectedSalary: { type: String, default: '' },
  expectedSalaryMin: { type: Number, default: null },
  openToRelocation: { type: Boolean, default: true },
  activeResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null }
}, { timestamps: true });

export const CandidateProfile = mongoose.models.CandidateProfile || mongoose.model('CandidateProfile', candidateProfileSchema);
