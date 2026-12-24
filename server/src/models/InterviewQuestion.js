import mongoose from 'mongoose';

const interviewQuestionSchema = new mongoose.Schema({
  sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewSession', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  category: { type: String, required: true },
  difficulty: { type: String, default: 'fresher' },
  questionText: { type: String, required: true },
  expectedTopics: { type: [String], default: [] },
  codingPrompt: {
    isCoding: { type: Boolean, default: false },
    language: { type: String, default: 'javascript' },
    functionName: { type: String, default: '' },
    starterCode: { type: String, default: '' },
    testCases: { type: [{ input: mongoose.Schema.Types.Mixed, expected: mongoose.Schema.Types.Mixed }], default: [] }
  },
  orderIndex: { type: Number, required: true },
  isFollowUp: { type: Boolean, default: false },
  parentQuestionId: { type: mongoose.Schema.Types.ObjectId, ref: 'InterviewQuestion', default: null }
}, { timestamps: true });

interviewQuestionSchema.index({ sessionId: 1, orderIndex: 1 });

export const InterviewQuestion = mongoose.models.InterviewQuestion || mongoose.model('InterviewQuestion', interviewQuestionSchema);
