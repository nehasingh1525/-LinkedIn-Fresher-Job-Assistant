import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { Resume, ResumeVersion } from '../models/index.js';
import { sanitizeFilename } from '../utils/crypto.js';
import { getOrCreateCandidateProfile, safeProfileResponse, syncProfileFields } from '../services/profileService.js';
import { analyzeATS, extractResumeText, parseResumeTextDeterministic, validateResumeBuffer } from '../services/ai/resumeIntelligenceService.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

export function createProfileRouter() {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const cp = await getOrCreateCandidateProfile(req.user);
      return res.json({ profile: safeProfileResponse(req.user, cp) });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/', requireAuth, async (req, res, next) => {
    try {
      if (req.body.email && !/^\S+@\S+\.\S+$/.test(req.body.email)) {
        return res.status(400).json({ error: 'Enter a valid profile email address.' });
      }
      const profile = await syncProfileFields(req.user, req.body);
      return res.json({ profile });
    } catch (error) {
      return next(error);
    }
  });

  // Legacy-compatible resume upload on profile (also creates a versioned Resume record)
  router.post('/resume', requireAuth, upload.single('resume'), async (req, res, next) => {
    try {
      const { format, mimeType } = validateResumeBuffer(req.file);
      let rawText = '';
      try {
        rawText = await extractResumeText(req.file.buffer, format);
      } catch {
        return res.status(400).json({ error: 'This file could not be read. Please upload a valid, text-based PDF or DOCX.' });
      }

      const safeName = sanitizeFilename(req.file.originalname);
      const parsedData = parseResumeTextDeterministic(rawText);
      const atsReport = analyzeATS({ rawText, parsedData });

      await Resume.updateMany({ userId: req.user._id }, { $set: { isPrimary: false } });
      const resume = await Resume.create({
        userId: req.user._id,
        title: safeName.replace(/\.(pdf|docx)$/i, ''),
        fileName: safeName,
        mimeType,
        fileSize: req.file.size,
        fileData: req.file.buffer,
        rawText: rawText.slice(0, 40000),
        parsedData,
        atsReport,
        isPrimary: true,
        source: 'upload'
      });

      await ResumeVersion.create({
        userId: req.user._id,
        resumeId: resume._id,
        versionNumber: 1,
        title: `${resume.title} (Original)`,
        content: {
          header: parsedData.contact,
          summary: parsedData.summary,
          skills: parsedData.skills,
          education: parsedData.education,
          projects: parsedData.projects,
          experience: parsedData.experience,
          certifications: parsedData.certifications
        },
        changesMade: ['Initial uploaded resume'],
        atsScore: atsReport.overallScore,
        createdBy: 'upload'
      });

      req.user.profile.resumeName = safeName;
      req.user.profile.resumeData = req.file.buffer;
      req.user.profile.resumeText = rawText.slice(0, 30000);
      await req.user.save();

      const cp = await getOrCreateCandidateProfile(req.user);
      cp.activeResumeId = resume._id;
      await cp.save();

      return res.json({ profile: safeProfileResponse(req.user, cp), resume });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/resume', requireAuth, async (req, res, next) => {
    try {
      if (req.user.profile?.resumeData) {
        const isDocx = (req.user.profile.resumeName || '').toLowerCase().endsWith('.docx');
        res.type(isDocx ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf');
        res.set('Content-Disposition', `inline; filename="${sanitizeFilename(req.user.profile.resumeName || 'resume.pdf')}"`);
        res.set('X-Content-Type-Options', 'nosniff');
        return res.send(req.user.profile.resumeData);
      }
      const primary = await Resume.findOne({ userId: req.user._id, isPrimary: true }).select('+fileData');
      if (!primary?.fileData) {
        return res.status(404).json({ error: 'No resume has been uploaded.' });
      }
      res.type(primary.mimeType || 'application/pdf');
      res.set('Content-Disposition', `inline; filename="${sanitizeFilename(primary.fileName)}"`);
      res.set('X-Content-Type-Options', 'nosniff');
      return res.send(primary.fileData);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
