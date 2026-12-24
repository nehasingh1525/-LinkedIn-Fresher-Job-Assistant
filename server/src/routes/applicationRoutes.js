import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { APPLICATION_STATUSES, Application, ApplicationHistory, Job, Reminder } from '../models/index.js';
import { buildPaginatedResponse, parsePagination } from '../utils/pagination.js';
import { sanitizeText } from '../utils/crypto.js';
import { getActiveResumeText, getOrCreateCandidateProfile } from '../services/profileService.js';
import { generateApplicationMaterials } from '../services/ai/applicationAssistantService.js';
import { createNotification } from '../services/notificationService.js';

const createAppSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(APPLICATION_STATUSES).optional().default('Preparing'),
  notes: z.string().max(4000).optional().default(''),
  resumeVersionId: z.string().nullable().optional()
});

const statusPatchSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  submissionConfirmed: z.boolean().optional().default(false),
  note: z.string().max(1000).optional().default('')
});

export function createApplicationRouter({ aiLimiter }) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 25, maxLimit: 100 });
      const { status = '', q = '' } = req.query;

      const filter = { userId: req.user._id };
      if (status && APPLICATION_STATUSES.includes(status)) filter.status = status;

      const [apps, total] = await Promise.all([
        Application.find(filter)
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate('jobId')
          .populate('resumeVersionId', 'title versionNumber atsScore')
          .lean(),
        Application.countDocuments(filter)
      ]);

      let items = apps.filter((a) => a.jobId);
      if (q) {
        const needle = String(q).toLowerCase();
        items = items.filter((a) =>
          [a.jobId.title, a.jobId.company, a.jobId.location, a.recruiterName, a.notes]
            .join(' ')
            .toLowerCase()
            .includes(needle)
        );
      }

      return res.json(buildPaginatedResponse(items, total, { page, limit }));
    } catch (error) {
      return next(error);
    }
  });

  router.post('/', requireAuth, validateBody(createAppSchema), async (req, res, next) => {
    try {
      const job = await Job.findOne({
        _id: req.validatedBody.jobId,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });

      let app = await Application.findOne({ userId: req.user._id, jobId: job._id });
      if (app) return res.json({ application: app, duplicate: true });

      app = await Application.create({
        userId: req.user._id,
        jobId: job._id,
        status: req.validatedBody.status === 'Applied' ? 'Preparing' : req.validatedBody.status,
        notes: sanitizeText(req.validatedBody.notes, 4000),
        resumeVersionId: req.validatedBody.resumeVersionId || null
      });

      await ApplicationHistory.create({
        applicationId: app._id,
        userId: req.user._id,
        fromStatus: '',
        toStatus: app.status,
        note: 'Application workspace initialized'
      });

      return res.status(201).json({ application: app, duplicate: false });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:id', requireAuth, async (req, res, next) => {
    try {
      const application = await Application.findOne({ _id: req.params.id, userId: req.user._id })
        .populate('jobId')
        .populate('resumeVersionId');
      if (!application) return res.status(404).json({ error: 'Application not found.' });

      const history = await ApplicationHistory.find({ applicationId: application._id, userId: req.user._id }).sort({ createdAt: -1 });
      return res.json({ application, history });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/:id', requireAuth, async (req, res, next) => {
    try {
      const app = await Application.findOne({ _id: req.params.id, userId: req.user._id });
      if (!app) return res.status(404).json({ error: 'Application not found.' });

      const stringFields = ['notes', 'recruiterName', 'recruiterEmail', 'companyDetails', 'coverLetter', 'recruiterMessage', 'connectionRequest', 'hrEmail', 'referralRequest'];
      for (const f of stringFields) {
        if (req.body[f] !== undefined) app[f] = sanitizeText(req.body[f], 12000);
      }
      if (req.body.resumeVersionId !== undefined) app.resumeVersionId = req.body.resumeVersionId || null;
      if (req.body.tone) app.tone = req.body.tone;
      if (req.body.workflowStep) app.workflowStep = req.body.workflowStep;
      if (Array.isArray(req.body.applicationAnswers)) app.applicationAnswers = req.body.applicationAnswers;
      if (req.body.tailoredTexts) app.tailoredTexts = { ...app.tailoredTexts, ...req.body.tailoredTexts };
      if (req.body.interviewDate !== undefined) app.interviewDate = req.body.interviewDate ? new Date(req.body.interviewDate) : null;
      if (req.body.followUpDate !== undefined) app.followUpDate = req.body.followUpDate ? new Date(req.body.followUpDate) : null;
      if (typeof req.body.reminderEnabled === 'boolean') app.reminderEnabled = req.body.reminderEnabled;

      await app.save();

      if (app.reminderEnabled && app.followUpDate) {
        await Reminder.findOneAndUpdate(
          { userId: req.user._id, applicationId: app._id, type: 'follow_up', status: 'pending' },
          {
            $set: {
              title: 'Follow up on job application',
              dueAt: app.followUpDate,
              emailNotify: Boolean(req.user.notificationPreferences?.email)
            }
          },
          { upsert: true }
        );
      }

      if (app.interviewDate) {
        await Reminder.findOneAndUpdate(
          { userId: req.user._id, applicationId: app._id, type: 'interview', status: 'pending' },
          {
            $set: {
              title: 'Upcoming scheduled interview',
              dueAt: app.interviewDate,
              emailNotify: Boolean(req.user.notificationPreferences?.email)
            }
          },
          { upsert: true }
        );
      }

      return res.json({ application: app });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/:id/status', requireAuth, validateBody(statusPatchSchema), async (req, res, next) => {
    try {
      const app = await Application.findOne({ _id: req.params.id, userId: req.user._id }).populate('jobId', 'title company');
      if (!app) return res.status(404).json({ error: 'Application not found.' });

      const { status, submissionConfirmed, note } = req.validatedBody;
      if (status === 'Applied' && submissionConfirmed !== true) {
        return res.status(400).json({ error: 'Explicit user confirmation is required before marking an application as Applied.' });
      }

      const prevStatus = app.status;
      app.status = status;
      if (status === 'Applied') {
        app.submissionConfirmed = true;
        app.appliedAt = new Date();
        app.workflowStep = 'submitted';
      }
      await app.save();

      await ApplicationHistory.create({
        applicationId: app._id,
        userId: req.user._id,
        fromStatus: prevStatus,
        toStatus: status,
        note: sanitizeText(note, 500) || `Status changed from ${prevStatus} to ${status}`
      });

      await createNotification({
        userId: req.user._id,
        type: 'application_status',
        title: `Application moved to ${status}`,
        message: `${app.jobId?.title || 'Job'} at ${app.jobId?.company || 'company'} is now "${status}".`,
        link: '/applications'
      });

      return res.json({ application: app });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/:id/generate', requireAuth, aiLimiter, async (req, res, next) => {
    try {
      if (req.body?.aiDataConsent !== true) {
        return res.status(400).json({ error: 'Explicit AI consent is required before generating application content.' });
      }

      const app = await Application.findOne({ _id: req.params.id, userId: req.user._id }).populate('jobId');
      if (!app || !app.jobId) return res.status(404).json({ error: 'Application or job not found.' });

      const cp = await getOrCreateCandidateProfile(req.user);
      if (!cp.fullName) return res.status(400).json({ error: 'Add your full name in Profile before generating materials.' });
      const { resumeText } = await getActiveResumeText(req.user, cp);

      const tone = ['Professional', 'Friendly', 'Concise', 'Formal'].includes(req.body.tone) ? req.body.tone : 'Professional';

      const { materials, meta } = await generateApplicationMaterials({
        userId: req.user._id,
        profile: cp,
        resumeText,
        job: app.jobId,
        tone,
        companyInfo: req.body.companyInfo || app.companyDetails || '',
        customQuestions: Array.isArray(req.body.customQuestions) ? req.body.customQuestions : []
      });

      app.tone = tone;
      app.coverLetter = materials.coverLetter;
      app.recruiterMessage = materials.recruiterMessage;
      app.connectionRequest = materials.connectionRequest;
      app.hrEmail = materials.hrEmail;
      app.referralRequest = materials.referralRequest;
      app.applicationAnswers = materials.applicationAnswers;
      app.tailoredTexts = materials.tailoredTexts;
      app.workflowStep = 'user_review';
      if (app.status === 'Saved' || app.status === 'Preparing') {
        app.status = 'Ready to Apply';
      }
      await app.save();

      return res.json({ application: app, resumeImprovements: materials.resumeImprovements, aiMeta: meta });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
