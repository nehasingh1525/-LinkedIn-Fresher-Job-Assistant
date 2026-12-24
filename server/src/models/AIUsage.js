import mongoose from 'mongoose';

const aiUsageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  provider: { type: String, required: true, index: true },
  model: { type: String, required: true },
  serviceName: { type: String, required: true, index: true },
  promptVersion: { type: String, default: 'v1' },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  totalTokens: { type: Number, default: 0 },
  estimatedCostUsd: { type: Number, default: 0 },
  latencyMs: { type: Number, default: 0 },
  status: { type: String, enum: ['success', 'error', 'rate_limited'], default: 'success', index: true },
  errorMessage: { type: String, default: '' }
}, { timestamps: true });

aiUsageSchema.index({ createdAt: -1 });

export const AIUsage = mongoose.models.AIUsage || mongoose.model('AIUsage', aiUsageSchema);
