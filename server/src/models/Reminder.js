import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', default: null },
  interviewId: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', default: null },
  title: { type: String, required: true },
  dueAt: { type: Date, required: true, index: true },
  type: { type: String, enum: ['follow_up', 'interview', 'learning', 'custom'], default: 'follow_up' },
  status: { type: String, enum: ['pending', 'triggered', 'dismissed', 'completed'], default: 'pending', index: true },
  emailNotify: { type: Boolean, default: false }
}, { timestamps: true });

export const Reminder = mongoose.models.Reminder || mongoose.model('Reminder', reminderSchema);
