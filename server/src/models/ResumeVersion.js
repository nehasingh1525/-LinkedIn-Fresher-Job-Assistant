import mongoose from 'mongoose';

const resumeVersionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true, index: true },
  versionNumber: { type: Number, required: true },
  targetJobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null, index: true },
  title: { type: String, required: true },
  content: {
    header: {
      fullName: { type: String, default: '' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      location: { type: String, default: '' },
      links: { type: [String], default: [] }
    },
    summary: { type: String, default: '' },
    skills: { type: [String], default: [] },
    education: { type: [mongoose.Schema.Types.Mixed], default: [] },
    projects: { type: [mongoose.Schema.Types.Mixed], default: [] },
    experience: { type: [mongoose.Schema.Types.Mixed], default: [] },
    certifications: { type: [String], default: [] }
  },
  changesMade: { type: [String], default: [] },
  traceabilityNotes: { type: [String], default: [] },
  atsScore: { type: Number, default: null },
  createdBy: { type: String, enum: ['upload', 'user', 'ai-draft'], default: 'user' }
}, { timestamps: true });

resumeVersionSchema.index({ resumeId: 1, versionNumber: -1 });

export const ResumeVersion = mongoose.models.ResumeVersion || mongoose.model('ResumeVersion', resumeVersionSchema);
