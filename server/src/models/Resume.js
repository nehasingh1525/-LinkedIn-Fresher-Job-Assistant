import mongoose from 'mongoose';

const resumeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true },
  fileName: { type: String, default: '' },
  mimeType: { type: String, default: '' },
  fileSize: { type: Number, default: 0 },
  fileData: { type: Buffer, default: null, select: false },
  rawText: { type: String, default: '' },
  parsedData: {
    contact: {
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
    certifications: { type: [String], default: [] },
    experience: { type: [mongoose.Schema.Types.Mixed], default: [] }
  },
  atsReport: { type: mongoose.Schema.Types.Mixed, default: null },
  isPrimary: { type: Boolean, default: false, index: true },
  source: { type: String, enum: ['upload', 'builder'], default: 'upload' },
  latestVersionNumber: { type: Number, default: 1 }
}, { timestamps: true });

resumeSchema.index({ userId: 1, createdAt: -1 });

export const Resume = mongoose.models.Resume || mongoose.model('Resume', resumeSchema);
