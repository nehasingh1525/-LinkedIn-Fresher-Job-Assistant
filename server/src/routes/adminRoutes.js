import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../middleware/audit.js';
import { AIUsage, Application, AuditLog, InterviewSession, Job, JobSource, User } from '../models/index.js';
import { getAIConfigurationStatus } from '../services/ai/aiProvider.js';
import { isEmailConfigured } from '../services/emailService.js';
import { syncJobSource } from '../services/jobs/jobDiscoveryService.js';

const sourceSchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(60),
  providerType: z.enum(['manual_linkedin', 'remotive', 'arbeitnow', 'adzuna', 'greenhouse', 'lever', 'rss', 'custom_api']),
  isEnabled: z.boolean().default(true),
  config: z.object({
    boardToken: z.string().optional().default(''),
    feedUrl: z.string().optional().default(''),
    country: z.string().optional().default('in'),
    defaultQuery: z.string().optional().default('software engineer')
  }).optional().default({})
});

export function createAdminRouter() {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get('/overview', async (_req, res, next) => {
    try {
      const [
        totalUsers,
        activeUsers,
        totalJobs,
        totalApplications,
        totalInterviews,
        aiStats,
        recentErrors,
        jobSources
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isActive: true }),
        Job.countDocuments(),
        Application.countDocuments(),
        InterviewSession.countDocuments(),
        AIUsage.aggregate([
          {
            $group: {
              _id: '$provider',
              calls: { $sum: 1 },
              totalTokens: { $sum: '$totalTokens' },
              totalCostUsd: { $sum: '$estimatedCostUsd' },
              errors: { $sum: { $cond: [{ $ne: ['$status', 'success'] }, 1, 0] } }
            }
          }
        ]),
        AIUsage.find({ status: { $ne: 'success' } }).sort({ createdAt: -1 }).limit(15).select('provider model serviceName status errorMessage createdAt').lean(),
        JobSource.find().sort({ name: 1 }).lean()
      ]);

      return res.json({
        systemStats: {
          totalUsers,
          activeUsers,
          totalJobs,
          totalApplications,
          totalInterviews
        },
        apiHealth: {
          database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
          ai: getAIConfigurationStatus(),
          emailConfigured: isEmailConfigured()
        },
        aiUsageByProvider: aiStats,
        recentErrors,
        jobSources
      });
    } catch (error) {
      return next(error);
    }
  });

  // Note: Strictly excludes user resumes, private messages, and candidate profile texts
  router.get('/users', async (req, res, next) => {
    try {
      const users = await User.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .select('email role isActive emailVerified lastActiveAt createdAt');
      return res.json({ users });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/users/:id', async (req, res, next) => {
    try {
      if (req.params.id === req.user._id.toString() && req.body.isActive === false) {
        return res.status(400).json({ error: 'You cannot suspend your own admin account.' });
      }
      const update = {};
      if (typeof req.body.isActive === 'boolean') update.isActive = req.body.isActive;
      if (['candidate', 'admin'].includes(req.body.role)) update.role = req.body.role;

      const target = await User.findByIdAndUpdate(
        req.params.id,
        { $set: update },
        { returnDocument: 'after' }
      ).select('email role isActive emailVerified lastActiveAt createdAt');
      if (!target) return res.status(404).json({ error: 'User not found.' });

      await recordAudit({
        req,
        action: 'admin.user_updated',
        resourceType: 'User',
        resourceId: target._id,
        details: update
      });

      return res.json({ user: target });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sources', validateBody(sourceSchema), async (req, res, next) => {
    try {
      const source = await JobSource.create(req.validatedBody);
      await recordAudit({ req, action: 'admin.job_source_created', resourceType: 'JobSource', resourceId: source._id });
      return res.status(201).json({ source });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/sources/:id', async (req, res, next) => {
    try {
      const update = {};
      if (typeof req.body.isEnabled === 'boolean') update.isEnabled = req.body.isEnabled;
      if (req.body.config) update.config = req.body.config;
      const source = await JobSource.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: 'after' });
      if (!source) return res.status(404).json({ error: 'Job source not found.' });
      await recordAudit({ req, action: 'admin.job_source_updated', resourceType: 'JobSource', resourceId: source._id });
      return res.json({ source });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sources/:id/sync', async (req, res, next) => {
    try {
      const result = await syncJobSource(req.params.id);
      await recordAudit({ req, action: 'admin.job_source_synced', resourceType: 'JobSource', resourceId: req.params.id });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  router.get('/audit-logs', async (_req, res, next) => {
    try {
      const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100).lean();
      return res.json({ logs });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
