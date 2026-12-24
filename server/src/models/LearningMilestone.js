import mongoose from 'mongoose';

const dailyTaskSchema = new mongoose.Schema({
  title: { type: String, required: true },
  estimatedMinutes: { type: Number, default: 30 },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null }
}, { _id: true });

const resourceItemSchema = new mongoose.Schema({
  title: { type: String, default: '' },
  url: { type: String, default: '' },
  type: { type: String, default: 'official_docs' },
  verified: { type: Boolean, default: true }
}, { _id: false });

const learningMilestoneSchema = new mongoose.Schema({
  roadmapId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningRoadmap', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  weekNumber: { type: Number, required: true },
  title: { type: String, required: true },
  skillName: { type: String, required: true },
  priority: { type: String, enum: ['critical', 'high', 'medium'], default: 'high' },
  dailyTasks: { type: [dailyTaskSchema], default: [] },
  practiceQuestions: { type: [String], default: [] },
  projectRecommendation: { type: String, default: '' },
  resources: { type: [resourceItemSchema], default: [] },
  revisionPlan: { type: String, default: '' },
  completed: { type: Boolean, default: false },
  completedAt: { type: Date, default: null }
}, { timestamps: true });

learningMilestoneSchema.index({ roadmapId: 1, weekNumber: 1 });

export const LearningMilestone = mongoose.models.LearningMilestone || mongoose.model('LearningMilestone', learningMilestoneSchema);
