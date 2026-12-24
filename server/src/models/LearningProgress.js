import mongoose from 'mongoose';

const learningProgressSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  roadmapId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningRoadmap', required: true, index: true },
  milestoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'LearningMilestone', default: null },
  skillName: { type: String, required: true },
  hoursLogged: { type: Number, default: 0, min: 0, max: 24 },
  topicsCovered: { type: [String], default: [] },
  projectCompleted: { type: Boolean, default: false },
  assessmentScore: { type: Number, default: null, min: 0, max: 100 },
  notes: { type: String, default: '' },
  loggedAt: { type: Date, default: Date.now }
}, { timestamps: true });

export const LearningProgress = mongoose.models.LearningProgress || mongoose.model('LearningProgress', learningProgressSchema);
