import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Application, ApplicationHistory, Job, JobMatch, JobSource, SavedJob } from '../models/index.js';
import { parsePagination, buildPaginatedResponse } from '../utils/pagination.js';
import { sanitizeText } from '../utils/crypto.js';
import { getActiveResumeText, getOrCreateCandidateProfile } from '../services/profileService.js';
import { analyzeJobDescription } from '../services/ai/jobDescriptionAnalyzer.js';
import { evaluateJobMatch } from '../services/ai/jobMatchingService.js';
import { generateApplicationMaterials } from '../services/ai/applicationAssistantService.js';
import { computeJobFingerprint, scoreJobRecommendation, syncJobSource } from '../services/jobs/jobDiscoveryService.js';

const analyzeSchema = z.object({
  title: z.string().max(200).optional().default('Untitled role'),
  company: z.string().max(200).optional().default('Company not specified'),
  location: z.string().max(200).optional().default('Not specified'),
  description: z.string().min(50, 'Paste a job description with at least 50 characters.').max(20000),
  linkedinUrl: z.string().optional().default(''),
  sourceUrl: z.string().optional().default(''),
  workMode: z.enum(['remote', 'hybrid', 'onsite', 'unspecified']).optional(),
  employmentType: z.enum(['full-time', 'internship', 'part-time', 'contract', 'unspecified']).optional(),
  salaryText: z.string().max(120).optional()
});

export function createJobRouter({ aiLimiter }) {
  const router = Router();

  // Backward-compatible user job list
  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const filter = { owner: req.user._id };
      if (req.query.status) filter.status = req.query.status;
      const jobs = await Job.find(filter).sort({ createdAt: -1 }).limit(200);
      return res.json({ jobs });
    } catch (error) {
      return next(error);
    }
  });

  // Advanced Job Discovery with multi-criteria search, filters, pagination, sorting, saved state
  router.get('/discover', requireAuth, async (req, res, next) => {
    try {
      const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 15, maxLimit: 50 });
      const {
        q = '',
        title = '',
        company = '',
        skill = '',
        location = '',
        workMode = '',
        employmentType = '',
        experienceLevel = '',
        fresherOnly = '',
        graduationYear = '',
        source = '',
        postedWithinDays = '',
        minSalary = '',
        includeExpired = 'false',
        savedOnly = 'false',
        bookmarkedOnly = 'false',
        sort = 'recent'
      } = req.query;

      const andClauses = [
        { $or: [{ owner: req.user._id }, { visibility: 'discovered' }] }
      ];

      if (includeExpired !== 'true') {
        andClauses.push({ isExpired: { $ne: true } });
      }
      if (q) {
        const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        andClauses.push({ $or: [{ title: rx }, { company: rx }, { location: rx }, { description: rx }, { requiredSkills: rx }] });
      }
      if (title) andClauses.push({ title: new RegExp(String(title).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });
      if (company) andClauses.push({ company: new RegExp(String(company).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });
      if (location) andClauses.push({ location: new RegExp(String(location).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') });
      if (skill) {
        const skills = String(skill).split(',').map((s) => s.trim()).filter(Boolean);
        if (skills.length) {
          andClauses.push({
            $or: skills.map((s) => ({
              $or: [
                { requiredSkills: new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
                { description: new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
              ]
            }))
          });
        }
      }
      if (workMode && workMode !== 'all') andClauses.push({ workMode });
      if (employmentType && employmentType !== 'all') andClauses.push({ employmentType });
      if (experienceLevel && experienceLevel !== 'all') andClauses.push({ experienceLevel });
      if (fresherOnly === 'true') {
        andClauses.push({ experienceLevel: { $in: ['fresher', 'entry-level'] } });
      }
      if (graduationYear) {
        andClauses.push({ graduationYears: Number(graduationYear) });
      }
      if (source && source !== 'all') andClauses.push({ source });
      if (postedWithinDays) {
        const cutoff = new Date(Date.now() - Number(postedWithinDays) * 24 * 60 * 60 * 1000);
        andClauses.push({ postedAt: { $gte: cutoff } });
      }
      if (minSalary) {
        andClauses.push({ $or: [{ salaryMax: { $gte: Number(minSalary) } }, { salaryMin: { $gte: Number(minSalary) } }] });
      }

      if (savedOnly === 'true' || bookmarkedOnly === 'true') {
        const savedFilter = { userId: req.user._id };
        if (savedOnly === 'true') savedFilter.isSaved = true;
        if (bookmarkedOnly === 'true') savedFilter.isBookmarked = true;
        const savedDocs = await SavedJob.find(savedFilter).select('jobId');
        andClauses.push({ _id: { $in: savedDocs.map((s) => s.jobId) } });
      }

      const mongoFilter = { $and: andClauses };
      const sortObj = sort === 'oldest' ? { postedAt: 1 } : { postedAt: -1, createdAt: -1 };

      const [jobs, total, cp] = await Promise.all([
        Job.find(mongoFilter).sort(sortObj).skip(skip).limit(limit).lean(),
        Job.countDocuments(mongoFilter),
        getOrCreateCandidateProfile(req.user)
      ]);

      const jobIds = jobs.map((j) => j._id);
      const [savedRecords, matchRecords] = await Promise.all([
        SavedJob.find({ userId: req.user._id, jobId: { $in: jobIds } }).lean(),
        JobMatch.find({ userId: req.user._id, jobId: { $in: jobIds } }).lean()
      ]);
      const savedMap = new Map(savedRecords.map((s) => [s.jobId.toString(), s]));
      const matchMap = new Map(matchRecords.map((m) => [m.jobId.toString(), m]));

      let enriched = jobs.map((job) => {
        const idStr = job._id.toString();
        const saved = savedMap.get(idStr);
        const matchRec = matchMap.get(idStr);
        const rec = scoreJobRecommendation(job, cp);
        return {
          ...job,
          isSaved: Boolean(saved?.isSaved),
          isBookmarked: Boolean(saved?.isBookmarked),
          lastViewedAt: saved?.lastViewedAt || null,
          computedMatch: matchRec || null,
          recommendationScore: rec.recommendationScore,
          recommendationReasons: rec.recommendationReasons
        };
      });

      if (sort === 'relevance') {
        enriched = enriched.sort((a, b) => (b.computedMatch?.overallScore ?? b.recommendationScore) - (a.computedMatch?.overallScore ?? a.recommendationScore));
      }

      return res.json(buildPaginatedResponse(enriched, total, { page, limit }));
    } catch (error) {
      return next(error);
    }
  });

  // Personalized Job Recommendations
  router.get('/recommendations', requireAuth, async (req, res, next) => {
    try {
      const cp = await getOrCreateCandidateProfile(req.user);
      const jobs = await Job.find({
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }],
        isExpired: { $ne: true }
      }).sort({ postedAt: -1 }).limit(100).lean();

      const scored = jobs
        .map((job) => ({ ...job, ...scoreJobRecommendation(job, cp) }))
        .filter((j) => j.recommendationScore > 0 || j.experienceLevel === 'fresher')
        .sort((a, b) => b.recommendationScore - a.recommendationScore)
        .slice(0, 12);

      return res.json({ recommendations: scored });
    } catch (error) {
      return next(error);
    }
  });

  // Recently viewed jobs
  router.get('/recent-views', requireAuth, async (req, res, next) => {
    try {
      const views = await SavedJob.find({ userId: req.user._id, lastViewedAt: { $ne: null } })
        .sort({ lastViewedAt: -1 })
        .limit(10)
        .populate('jobId');
      return res.json({
        items: views.filter((v) => v.jobId).map((v) => ({
          ...v.jobId.toObject(),
          isSaved: v.isSaved,
          isBookmarked: v.isBookmarked,
          lastViewedAt: v.lastViewedAt
        }))
      });
    } catch (error) {
      return next(error);
    }
  });

  // Job sources list + sync trigger
  router.get('/sources', requireAuth, async (_req, res, next) => {
    try {
      const sources = await JobSource.find().sort({ name: 1 });
      return res.json({ sources });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sources/:id/sync', requireAuth, async (req, res, next) => {
    try {
      const result = await syncJobSource(req.params.id);
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  // Analyze & submit a LinkedIn or custom job description (preserves legacy /api/jobs/analyze)
  router.post('/analyze', requireAuth, validateBody(analyzeSchema), async (req, res, next) => {
    try {
      const { title, company, location, description, linkedinUrl, sourceUrl, workMode, employmentType, salaryText } = req.validatedBody;
      if (linkedinUrl) {
        let parsedUrl;
        try {
          parsedUrl = new URL(linkedinUrl);
        } catch {
          return res.status(400).json({ error: 'Enter a valid LinkedIn job URL.' });
        }
        if (parsedUrl.protocol !== 'https:' || !['linkedin.com', 'www.linkedin.com'].includes(parsedUrl.hostname) || !parsedUrl.pathname.startsWith('/jobs/')) {
          return res.status(400).json({ error: 'Only original LinkedIn Jobs URLs are supported.' });
        }
      }

      const cleanTitle = sanitizeText(title || 'Untitled role', 200);
      const cleanCompany = sanitizeText(company || 'Company not specified', 200);
      const cleanLocation = sanitizeText(location || 'Not specified', 200);
      const cleanDescription = sanitizeText(description, 20000);

      const fingerprint = computeJobFingerprint({ title: cleanTitle, company: cleanCompany, description: cleanDescription });
      let job = await Job.findOne({ owner: req.user._id, fingerprint });
      if (job) {
        return res.status(200).json({ job, duplicate: true });
      }

      const cp = await getOrCreateCandidateProfile(req.user);
      const { resume, resumeText } = await getActiveResumeText(req.user, cp);
      const jdParsed = await analyzeJobDescription({
        userId: req.user._id,
        title: cleanTitle,
        company: cleanCompany,
        location: cleanLocation,
        description: cleanDescription,
        useAI: false
      });

      const matchResult = await evaluateJobMatch({
        userId: req.user._id,
        job: {
          title: cleanTitle,
          company: cleanCompany,
          location: cleanLocation,
          description: cleanDescription,
          requiredSkills: jdParsed.requiredSkills,
          preferredSkills: jdParsed.preferredSkills,
          salaryText: salaryText || jdParsed.salaryText
        },
        profile: cp,
        resumeText,
        weights: req.user.matchingWeights
      });

      const suitable = matchResult.overallScore >= 50 && matchResult.eligibilityStatus !== 'Not Eligible';

      job = await Job.create({
        owner: req.user._id,
        visibility: 'private',
        title: cleanTitle,
        company: cleanCompany,
        location: cleanLocation,
        workMode: workMode || jdParsed.workMode,
        employmentType: employmentType || jdParsed.employmentType,
        experienceLevel: jdParsed.experienceLevel,
        minExperienceYears: jdParsed.minExperienceYears,
        maxExperienceYears: jdParsed.maxExperienceYears,
        graduationYears: jdParsed.graduationYears,
        salaryText: salaryText || jdParsed.salaryText,
        description: cleanDescription,
        requiredSkills: jdParsed.requiredSkills,
        preferredSkills: jdParsed.preferredSkills,
        source: linkedinUrl ? 'linkedin_manual' : 'custom_manual',
        sourceUrl: sourceUrl || linkedinUrl || '',
        linkedinUrl: linkedinUrl || '',
        fingerprint,
        match: matchResult,
        status: suitable ? 'Matched' : 'New Job'
      });

      const jobMatch = await JobMatch.findOneAndUpdate(
        { userId: req.user._id, jobId: job._id },
        { $set: { ...matchResult, userId: req.user._id, jobId: job._id, resumeId: resume?._id || null, computedAt: new Date() } },
        { upsert: true, returnDocument: 'after' }
      );

      return res.status(201).json({ job, jobMatch, duplicate: false });
    } catch (error) {
      return next(error);
    }
  });

  // Get single job & record view
  router.get('/:id', requireAuth, async (req, res, next) => {
    try {
      const job = await Job.findOne({
        _id: req.params.id,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });

      await Job.updateOne({ _id: job._id }, { $inc: { viewCount: 1 } });
      await SavedJob.updateOne(
        { userId: req.user._id, jobId: job._id },
        { $set: { lastViewedAt: new Date() }, $setOnInsert: { isSaved: false, isBookmarked: false } },
        { upsert: true }
      );

      const [saved, jobMatch, application] = await Promise.all([
        SavedJob.findOne({ userId: req.user._id, jobId: job._id }),
        JobMatch.findOne({ userId: req.user._id, jobId: job._id }),
        Application.findOne({ userId: req.user._id, jobId: job._id })
      ]);

      return res.json({ job, saved, jobMatch, application });
    } catch (error) {
      return next(error);
    }
  });

  // Run or refresh explainable match analysis on any accessible job
  router.post('/:id/match', requireAuth, aiLimiter, async (req, res, next) => {
    try {
      const job = await Job.findOne({
        _id: req.params.id,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });

      const useSemanticAI = Boolean(req.body?.useSemanticAI && req.body?.aiDataConsent === true);
      const cp = await getOrCreateCandidateProfile(req.user);
      const { resume, resumeText } = await getActiveResumeText(req.user, cp);

      const matchResult = await evaluateJobMatch({
        userId: req.user._id,
        job,
        profile: cp,
        resumeText,
        weights: req.body?.weights || req.user.matchingWeights,
        useSemanticAI
      });

      const jobMatch = await JobMatch.findOneAndUpdate(
        { userId: req.user._id, jobId: job._id },
        { $set: { ...matchResult, userId: req.user._id, jobId: job._id, resumeId: resume?._id || null, computedAt: new Date() } },
        { upsert: true, returnDocument: 'after' }
      );

      if (job.owner && job.owner.toString() === req.user._id.toString()) {
        job.match = matchResult;
        await job.save();
      }

      return res.json({ jobMatch });
    } catch (error) {
      return next(error);
    }
  });

  // Save / bookmark / flag expired
  router.post('/:id/save', requireAuth, async (req, res, next) => {
    try {
      const job = await Job.findOne({
        _id: req.params.id,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });

      const update = {};
      if (typeof req.body.isSaved === 'boolean') update.isSaved = req.body.isSaved;
      if (typeof req.body.isBookmarked === 'boolean') update.isBookmarked = req.body.isBookmarked;
      if (typeof req.body.notes === 'string') update.notes = sanitizeText(req.body.notes, 1000);

      const saved = await SavedJob.findOneAndUpdate(
        { userId: req.user._id, jobId: job._id },
        { $set: update },
        { upsert: true, returnDocument: 'after' }
      );

      // Ensure an Application record in 'Saved' status exists when saved
      if (update.isSaved === true) {
        const existingApp = await Application.findOne({ userId: req.user._id, jobId: job._id });
        if (!existingApp) {
          const app = await Application.create({ userId: req.user._id, jobId: job._id, status: 'Saved' });
          await ApplicationHistory.create({ applicationId: app._id, userId: req.user._id, fromStatus: '', toStatus: 'Saved', note: 'Saved from job discovery' });
        }
      }

      return res.json({ saved });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/:id/expired', requireAuth, async (req, res, next) => {
    try {
      const job = await Job.findOne({
        _id: req.params.id,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });
      job.isExpired = Boolean(req.body.isExpired ?? true);
      await job.save();
      return res.json({ job });
    } catch (error) {
      return next(error);
    }
  });

  // Backward-compatible status patch
  router.patch('/:id/status', requireAuth, async (req, res, next) => {
    try {
      const { status, submissionConfirmed } = req.body;
      if (status === 'Application Submitted' && submissionConfirmed !== true) {
        return res.status(400).json({ error: 'Confirm that you manually submitted the application before updating this status.' });
      }
      const update = { status };
      if (status === 'Application Submitted') update.submittedConfirmedAt = new Date();
      const job = await Job.findOneAndUpdate(
        { _id: req.params.id, owner: req.user._id },
        { $set: update },
        { returnDocument: 'after', runValidators: true }
      );
      if (!job) return res.status(404).json({ error: 'Job not found.' });
      return res.json({ job });
    } catch (error) {
      return next(error);
    }
  });

  // Backward-compatible AI preparation endpoint
  router.post('/:id/prepare', requireAuth, aiLimiter, async (req, res, next) => {
    try {
      if (req.body.aiDataConsent !== true) {
        return res.status(400).json({ error: 'Explicitly approve sharing the listed profile and job details with the configured AI provider before preparation.' });
      }
      const job = await Job.findOne({
        _id: req.params.id,
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }]
      });
      if (!job) return res.status(404).json({ error: 'Job not found.' });

      const cp = await getOrCreateCandidateProfile(req.user);
      if (!cp.fullName) {
        return res.status(400).json({ error: 'Add your name to your profile before preparing application materials.' });
      }
      const { resumeText } = await getActiveResumeText(req.user, cp);

      const { materials } = await generateApplicationMaterials({
        userId: req.user._id,
        profile: cp,
        resumeText,
        job,
        tone: req.body.tone || 'Professional',
        companyInfo: req.body.companyInfo || '',
        customQuestions: Array.isArray(req.body.customQuestions) ? req.body.customQuestions : []
      });

      if (job.owner && job.owner.toString() === req.user._id.toString()) {
        job.preparation = materials;
        if (job.status === 'Matched' || job.status === 'New Job') job.status = 'Ready to Apply';
        await job.save();
      }

      // Sync with Application record too
      await Application.findOneAndUpdate(
        { userId: req.user._id, jobId: job._id },
        {
          $set: {
            tone: req.body.tone || 'Professional',
            coverLetter: materials.coverLetter,
            recruiterMessage: materials.recruiterMessage,
            connectionRequest: materials.connectionRequest,
            hrEmail: materials.hrEmail,
            referralRequest: materials.referralRequest,
            applicationAnswers: materials.applicationAnswers,
            tailoredTexts: materials.tailoredTexts,
            workflowStep: 'user_review'
          },
          $setOnInsert: { status: 'Ready to Apply' }
        },
        { upsert: true, returnDocument: 'after' }
      );

      return res.json({ job, preparation: materials });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
