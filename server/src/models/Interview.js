import mongoose from 'mongoose';

const interviewSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
  title: { type: String, required: true },
  company: { type: String, default: '' },
  role: { type: String, required: true },
  interviewType: {
    type: String,
    enum: ['technical', 'dsa', 'hr', 'behavioral', 'project', 'system_design', 'mixed'],
    default: 'mixed'
  },
  difficulty: { type: String, enum: ['fresher', 'easy', 'medium', 'hard'], default: 'fresher' },
  categories: { type: [String], default: ['Technical', 'Project-based', 'HR'] },
  durationMinutes: { type: Number, default: 20, min: 5, max: 120 },
  mode: { type: String, enum: ['text', 'voice'], default: 'text' }
}, { timestamps: true });

export const Interview = mongoose.models.Interview || mongoose.model('Interview', interviewSchema);
