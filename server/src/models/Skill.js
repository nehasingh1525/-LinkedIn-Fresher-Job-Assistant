import mongoose from 'mongoose';

const skillSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  category: { type: String, default: 'General' },
  aliases: { type: [String], default: [] },
  curatedResources: {
    type: [{
      title: { type: String, required: true },
      url: { type: String, required: true },
      type: { type: String, enum: ['official_docs', 'guide', 'practice'], default: 'official_docs' }
    }],
    default: []
  }
}, { timestamps: true });

export const Skill = mongoose.models.Skill || mongoose.model('Skill', skillSchema);
