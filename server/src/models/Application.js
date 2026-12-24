import mongoose from 'mongoose';

export const APPLICATION_STATUSES = [
  'Saved',
  'Preparing',
  'Ready to Apply',
  'Applied',
  'Assessment',
  'Interview Scheduled',
  'Interview Completed',
  'Offer Received',
  'Rejected',
  'Withdrawn'
];

const applicationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  status: { type: String, enum: APPLICATION_STATUSES, default: 'Saved', index: true },
  resumeVersionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion', default: null },
  tone: { type: String, enum: ['Professional', 'Friendly', 'Concise', 'Formal'], default: 'Professional' },
  coverLetter: { type: String, default: '' },
  recruiterMessage: { type: String, default: '' },
  connectionRequest: { type: String, default: '' },
  hrEmail: { type: String, default: '' },
  referralRequest: { type: String, default: '' },
  applicationAnswers: { type: [{ question: String, answer: String }], default: [] },
  tailoredTexts: {
    whyHireMe: { type: String, default: '' },
    tellMeAboutYourself: { type: String, default: '' },
    careerObjective: { type: String, default: '' },
    professionalSummary: { type: String, default: '' },
    expectedSalaryResponse: { type: String, default: '' },
    projectExplanation: { type: String, default: '' }
  },
  workflowStep: {
    type: String,
    enum: ['job_selected', 'match_analyzed', 'resume_optimized', 'cover_letter', 'answers_prepared', 'user_review', 'submitted'],
    default: 'job_selected'
  },
  notes: { type: String, default: '' },
  recruiterName: { type: String, default: '' },
  recruiterEmail: { type: String, default: '' },
  companyDetails: { type: String, default: '' },
  interviewDate: { type: Date, default: null },
  followUpDate: { type: Date, default: null },
  reminderEnabled: { type: Boolean, default: false },
  appliedAt: { type: Date, default: null },
  submissionConfirmed: { type: Boolean, default: false }
}, { timestamps: true });

applicationSchema.index({ userId: 1, jobId: 1 }, { unique: true });

export const Application = mongoose.models.Application || mongoose.model('Application', applicationSchema);
