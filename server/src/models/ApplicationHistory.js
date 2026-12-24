import mongoose from 'mongoose';

const applicationHistorySchema = new mongoose.Schema({
  applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  fromStatus: { type: String, default: '' },
  toStatus: { type: String, required: true },
  note: { type: String, default: '' },
  changedBy: { type: String, enum: ['user', 'system'], default: 'user' }
}, { timestamps: true });

applicationHistorySchema.index({ applicationId: 1, createdAt: -1 });

export const ApplicationHistory = mongoose.models.ApplicationHistory || mongoose.model('ApplicationHistory', applicationHistorySchema);
