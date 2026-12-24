import mongoose from 'mongoose';

const savedJobSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  isSaved: { type: Boolean, default: false },
  isBookmarked: { type: Boolean, default: false },
  lastViewedAt: { type: Date, default: null },
  notes: { type: String, default: '' }
}, { timestamps: true });

savedJobSchema.index({ userId: 1, jobId: 1 }, { unique: true });

export const SavedJob = mongoose.models.SavedJob || mongoose.model('SavedJob', savedJobSchema);
