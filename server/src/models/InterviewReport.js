import mongoose from 'mongoose';

const interviewReportSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewSession', required: true, unique: true, index: true },
  interviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  overallScore: { type: Number, required: true },
  topicWisePerformance: { type: [{ category: String, averageScore: Number, questionCount: Number }], default: [] },
  strengths: { type: [String], default: [] },
  weakAreas: { type: [String], default: [] },
  suggestedPractice: { type: [String], default: [] },
  recommendedNextInterview: { type: String, default: '' }
}, { timestamps: true });

export const InterviewReport = mongoose.models.InterviewReport || mongoose.model('InterviewReport', interviewReportSchema);
