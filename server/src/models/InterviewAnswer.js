import mongoose from 'mongoose';

const interviewAnswerSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewSession', required: true, index: true },
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewQuestion', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  answerText: { type: String, default: '' },
  codeSubmission: { type: String, default: '' },
  testResults: {
    ran: { type: Boolean, default: false },
    passed: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    details: { type: [mongoose.Schema.Types.Mixed], default: [] }
  },
  evaluation: {
    technicalCorrectness: { type: Number, default: 0 },
    conceptualUnderstanding: { type: Number, default: 0 },
    communication: { type: Number, default: 0 },
    answerStructure: { type: Number, default: 0 },
    problemSolving: { type: Number, default: 0 },
    relevance: { type: Number, default: 0 },
    completeness: { type: Number, default: 0 },
    overallScore: { type: Number, default: 0 },
    feedback: { type: String, default: '' },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    modelAnswerHint: { type: String, default: '' }
  },
  followUpQuestionText: { type: String, default: '' }
}, { timestamps: true });

interviewAnswerSchema.index({ sessionId: 1, questionId: 1 }, { unique: true });

export const InterviewAnswer = mongoose.models.InterviewAnswer || mongoose.model('InterviewAnswer', interviewAnswerSchema);
