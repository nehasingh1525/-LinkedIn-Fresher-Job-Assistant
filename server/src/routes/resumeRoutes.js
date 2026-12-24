import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Job, Resume, ResumeVersion } from '../models/index.js';
import { sanitizeFilename } from '../utils/crypto.js';
import { getOrCreateCandidateProfile } from '../services/profileService.js';
import {
  analyzeATS,
  exportResumeToDocxBuffer,
  exportResumeToPdfBuffer,
  extractResumeText,
  generateTailoredResumeDraft,
  parseResumeTextDeterministic,
  validateResumeBuffer
} from '../services/ai/resumeIntelligenceService.js';
import { createNotification } from '../services/notificationService.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

const tailoredSchema = z.object({
  jobId: z.string().min(1),
  useAI: z.boolean().optional().default(false),
  aiDataConsent: z.boolean().optional().default(false)
});

const versionUpdateSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  content: z.object({
    header: z.any().optional(),
    summary: z.string().optional(),
    skills: z.array(z.string()).optional(),
    education: z.array(z.any()).optional(),
    projects: z.array(z.any()).optional(),
    experience: z.array(z.any()).optional(),
    certifications: z.array(z.string()).optional()
  }),
  changesMade: z.array(z.string()).optional()
});

export function createResumeRouter({ aiLimiter }) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const resumes = await Resume.find({ userId: req.user._id }).sort({ isPrimary: -1, updatedAt: -1 });
      return res.json({ resumes });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/upload', requireAuth, upload.single('resume'), async (req, res, next) => {
    try {
      const { format, mimeType } = validateResumeBuffer(req.file);
      let rawText = '';
      try {
        rawText = await extractResumeText(req.file.buffer, format);
      } catch {
        return res.status(400).json({ error: 'Could not extract text from this file. Upload a valid text-based PDF or DOCX.' });
      }

      const safeName = sanitizeFilename(req.file.originalname);
      const parsedData = parseResumeTextDeterministic(rawText);
      const atsReport = analyzeATS({ rawText, parsedData });
      const title = String(req.body?.title || safeName.replace(/\.(pdf|docx)$/i, '')).slice(0, 120);
      const makePrimary = req.body?.isPrimary === 'true' || (await Resume.countDocuments({ userId: req.user._id })) === 0;

      if (makePrimary) {
        await Resume.updateMany({ userId: req.user._id }, { $set: { isPrimary: false } });
      }

      const resume = await Resume.create({
        userId: req.user._id,
        title,
        fileName: safeName,
        mimeType,
        fileSize: req.file.size,
        fileData: req.file.buffer,
        rawText: rawText.slice(0, 40000),
        parsedData,
        atsReport,
        isPrimary: makePrimary,
        source: 'upload'
      });

      const version = await ResumeVersion.create({
        userId: req.user._id,
        resumeId: resume._id,
        versionNumber: 1,
        title: `${title} (v1 Original)`,
        content: {
          header: parsedData.contact,
          summary: parsedData.summary,
          skills: parsedData.skills,
          education: parsedData.education,
          projects: parsedData.projects,
          experience: parsedData.experience,
          certifications: parsedData.certifications
        },
        changesMade: ['Uploaded original resume'],
        atsScore: atsReport.overallScore,
        createdBy: 'upload'
      });

      if (makePrimary) {
        req.user.profile.resumeName = safeName;
        req.user.profile.resumeData = req.file.buffer;
        req.user.profile.resumeText = rawText.slice(0, 30000);
        await req.user.save();
        const cp = await getOrCreateCandidateProfile(req.user);
        cp.activeResumeId = resume._id;
        await cp.save();
      }

      await createNotification({
        userId: req.user._id,
        type: 'resume_analysis',
        title: 'Resume uploaded & analyzed',
        message: `"${title}" scored ${atsReport.overallScore}/100 on NextStep structural & keyword completeness checks.`,
        link: '/resumes'
      });

      return res.status(201).json({ resume, version });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:id', requireAuth, async (req, res, next) => {
    try {
      const resume = await Resume.findOne({ _id: req.params.id, userId: req.user._id });
      if (!resume) return res.status(404).json({ error: 'Resume not found.' });
      const versions = await ResumeVersion.find({ resumeId: resume._id, userId: req.user._id }).sort({ versionNumber: -1 });
      return res.json({ resume, versions });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:id/download', requireAuth, async (req, res, next) => {
    try {
      const resume = await Resume.findOne({ _id: req.params.id, userId: req.user._id }).select('+fileData');
      if (!resume || !resume.fileData) return res.status(404).json({ error: 'Original file not found.' });
      res.type(resume.mimeType || 'application/pdf');
      res.set('Content-Disposition', `attachment; filename="${sanitizeFilename(resume.fileName)}"`);
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(resume.fileData);
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/:id/parsed', requireAuth, async (req, res, next) => {
    try {
      const resume = await Resume.findOne({ _id: req.params.id, userId: req.user._id });
      if (!resume) return res.status(404).json({ error: 'Resume not found.' });
      if (req.body.parsedData) {
        resume.parsedData = { ...resume.parsedData, ...req.body.parsedData };
      }
      if (req.body.title) resume.title = String(req.body.title).slice(0, 120);
      if (req.body.isPrimary === true) {
        await Resume.updateMany({ userId: req.user._id }, { $set: { isPrimary: false } });
        resume.isPrimary = true;
        const cp = await getOrCreateCandidateProfile(req.user);
        cp.activeResumeId = resume._id;
        await cp.save();
      }
      resume.atsReport = analyzeATS({ rawText: resume.rawText, parsedData: resume.parsedData });
      await resume.save();
      return res.json({ resume });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
      const resume = await Resume.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
      if (!resume) return res.status(404).json({ error: 'Resume not found.' });
      await ResumeVersion.deleteMany({ resumeId: resume._id, userId: req.user._id });
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/:id/ats', requireAuth, async (req, res, next) => {
    try {
      const resume = await Resume.findOne({ _id: req.params.id, userId: req.user._id });
      if (!resume) return res.status(404).json({ error: 'Resume not found.' });
      let job = null;
      if (req.body?.jobId) {
        job = await Job.findOne({
          _id: req.body.jobId,
          $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
        });
      }
      const atsReport = analyzeATS({ rawText: resume.rawText, parsedData: resume.parsedData, job });
      resume.atsReport = atsReport;
      await resume.save();
      return res.json({ atsReport });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/:id/tailor', requireAuth, aiLimiter, validateBody(tailoredSchema), async (req, res, next) => {
    try {
      if (req.validatedBody.useAI && req.validatedBody.aiDataConsent !== true) {
        return res.status(400).json({ error: 'Explicit AI consent is required before sending resume data to an AI provider.' });
      }
      const resume = await Resume.findOne({ _id: req.params.id, userId: req.user._id });
      if (!resume) return res.status(404).json({ error: 'Resume not found.' });

      const job = await Job.findOne({
        _id: req.validatedBody.jobId,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Target job not found.' });

      const cp = await getOrCreateCandidateProfile(req.user);
      const draft = await generateTailoredResumeDraft({
        userId: req.user._id,
        profile: cp,
        resume,
        job,
        useAI: req.validatedBody.useAI
      });

      const nextVersionNumber = (resume.latestVersionNumber || 1) + 1;
      resume.latestVersionNumber = nextVersionNumber;
      await resume.save();

      const tailoredText = [
        draft.content.summary,
        (draft.content.skills || []).join(', '),
        ...(draft.content.projects || []).map((p) => `${p.title} ${p.description}`)
      ].join('\n');
      const atsAfter = analyzeATS({ rawText: tailoredText, parsedData: { contact: draft.content.header, skills: draft.content.skills }, job });

      const version = await ResumeVersion.create({
        userId: req.user._id,
        resumeId: resume._id,
        versionNumber: nextVersionNumber,
        targetJobId: job._id,
        title: `${resume.title} — ${job.title} @ ${job.company}`,
        content: draft.content,
        changesMade: draft.changesMade,
        traceabilityNotes: draft.traceabilityNotes,
        atsScore: atsAfter.overallScore,
        createdBy: draft.usedAI ? 'ai-draft' : 'user'
      });

      return res.status(201).json({ version, atsScore: atsAfter });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/versions/:versionId', requireAuth, validateBody(versionUpdateSchema), async (req, res, next) => {
    try {
      const version = await ResumeVersion.findOne({ _id: req.params.versionId, userId: req.user._id });
      if (!version) return res.status(404).json({ error: 'Resume version not found.' });
      if (req.validatedBody.title) version.title = req.validatedBody.title;
      version.content = { ...version.content, ...req.validatedBody.content };
      if (req.validatedBody.changesMade) version.changesMade = req.validatedBody.changesMade;
      await version.save();
      return res.json({ version });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/versions/:versionId/export', requireAuth, async (req, res, next) => {
    try {
      const version = await ResumeVersion.findOne({ _id: req.params.versionId, userId: req.user._id });
      if (!version) return res.status(404).json({ error: 'Resume version not found.' });
      const format = req.query.format === 'docx' ? 'docx' : 'pdf';
      const safeName = sanitizeFilename(version.title || 'nextstep-resume');

      if (format === 'docx') {
        const buffer = await exportResumeToDocxBuffer(version.content);
        res.type('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        res.set('Content-Disposition', `attachment; filename="${safeName}.docx"`);
        res.set('X-Content-Type-Options', 'nosniff');
        return res.send(buffer);
      }

      const buffer = await exportResumeToPdfBuffer(version.content);
      res.type('application/pdf');
      res.set('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(buffer);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
