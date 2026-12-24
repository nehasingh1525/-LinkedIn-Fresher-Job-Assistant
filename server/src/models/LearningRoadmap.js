import mongoose from 'mongoose';

const learningRoadmapSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetJobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', default: null },
  targetRole: { type: String, required: true },
  title: { type: String, required: true },
  existingSkills: { type: [String], default: [] },
  missingSkills: { type: [String], default: [] },
  weakSkills: { type: [String], default: [] },
  highPrioritySkills: { type: [String], default: [] },
  dailyGoalMinutes: { type: Number, default: 60, min: 15, max: 480 },
  totalWeeks: { type: Number, default: 4, min: 1, max: 24 },
  completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
  status: { type: String, enum: ['active', 'completed', 'archived'], default: 'active' }
}, { timestamps: true });

export const LearningRoadmap = mongoose.models.LearningRoadmap || mongoose.model('LearningRoadmap', learningRoadmapSchema);
