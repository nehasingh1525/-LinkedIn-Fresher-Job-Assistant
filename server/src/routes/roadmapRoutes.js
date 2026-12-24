import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Job, LearningMilestone, LearningProgress, LearningRoadmap } from '../models/index.js';
import { getActiveResumeText, getOrCreateCandidateProfile } from '../services/profileService.js';
import { analyzeSkillGap, generatePersonalizedRoadmap } from '../services/ai/roadmapService.js';
import { createNotification } from '../services/notificationService.js';

const createRoadmapSchema = z.object({
  targetJobId: z.string().nullable().optional(),
  targetRole: z.string().min(2).max(160),
  dailyGoalMinutes: z.number().int().min(15).max(480).default(60),
  totalWeeks: z.number().int().min(1).max(16).default(4)
});

const logProgressSchema = z.object({
  milestoneId: z.string().nullable().optional(),
  skillName: z.string().min(1).max(100),
  hoursLogged: z.number().min(0).max(24),
  topicsCovered: z.array(z.string()).optional().default([]),
  projectCompleted: z.boolean().optional().default(false),
  assessmentScore: z.number().min(0).max(100).nullable().optional(),
  notes: z.string().max(1000).optional().default('')
});

export function createRoadmapRouter({ aiLimiter }) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const roadmaps = await LearningRoadmap.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
      const roadmapIds = roadmaps.map((r) => r._id);
      const [milestones, progress] = await Promise.all([
        LearningMilestone.find({ roadmapId: { $in: roadmapIds }, userId: req.user._id }).sort({ weekNumber: 1 }).lean(),
        LearningProgress.find({ userId: req.user._id }).sort({ loggedAt: -1 }).limit(50).lean()
      ]);

      return res.json({ roadmaps, milestones, progress });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/skill-gap', requireAuth, async (req, res, next) => {
    try {
      let job = null;
      if (req.body?.targetJobId) {
        job = await Job.findOne({ _id: req.body.targetJobId, $or: [{ owner: req.user._id }, { visibility: 'discovered' }] });
      }
      const cp = await getOrCreateCandidateProfile(req.user);
      const { resumeText } = await getActiveResumeText(req.user, cp);
      const gap = analyzeSkillGap({
        profile: cp,
        resumeText,
        targetRole: req.body?.targetRole || job?.title || cp.preferredRoles || 'Software Engineer',
        job
      });
      return res.json({ gap });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/', requireAuth, aiLimiter, validateBody(createRoadmapSchema), async (req, res, next) => {
    try {
      const { targetJobId, targetRole, dailyGoalMinutes, totalWeeks } = req.validatedBody;
      let job = null;
      if (targetJobId) {
        job = await Job.findOne({ _id: targetJobId, $or: [{ owner: req.user._id }, { visibility: 'discovered' }] });
      }
      const cp = await getOrCreateCandidateProfile(req.user);
      const { resumeText } = await getActiveResumeText(req.user, cp);

      const { gap, milestones } = await generatePersonalizedRoadmap({
        userId: req.user._id,
        profile: cp,
        resumeText,
        targetRole,
        job,
        dailyGoalMinutes,
        totalWeeks
      });

      const roadmap = await LearningRoadmap.create({
        userId: req.user._id,
        targetJobId: job?._id || null,
        targetRole,
        title: `${targetRole} — ${totalWeeks}-Week Roadmap`,
        existingSkills: gap.existingSkills,
        missingSkills: gap.missingSkills,
        weakSkills: gap.weakSkills,
        highPrioritySkills: gap.highPrioritySkills,
        dailyGoalMinutes,
        totalWeeks,
        completionPercentage: 0
      });

      const milestoneDocs = await LearningMilestone.insertMany(
        milestones.map((m) => ({
          ...m,
          roadmapId: roadmap._id,
          userId: req.user._id
        }))
      );

      return res.status(201).json({ roadmap, milestones: milestoneDocs });
    } catch (error) {
      return next(error);
    }
  });

  router.patch('/milestones/:milestoneId/tasks/:taskId', requireAuth, async (req, res, next) => {
    try {
      const milestone = await LearningMilestone.findOne({ _id: req.params.milestoneId, userId: req.user._id });
      if (!milestone) return res.status(404).json({ error: 'Milestone not found.' });

      const task = milestone.dailyTasks.id(req.params.taskId);
      if (!task) return res.status(404).json({ error: 'Task not found.' });

      task.completed = typeof req.body.completed === 'boolean' ? req.body.completed : !task.completed;
      task.completedAt = task.completed ? new Date() : null;

      const allDone = milestone.dailyTasks.length > 0 && milestone.dailyTasks.every((t) => t.completed);
      milestone.completed = allDone;
      milestone.completedAt = allDone ? new Date() : null;
      await milestone.save();

      // Recalculate roadmap completionPercentage
      const allMilestones = await LearningMilestone.find({ roadmapId: milestone.roadmapId, userId: req.user._id });
      let totalTasks = 0;
      let doneTasks = 0;
      for (const m of allMilestones) {
        totalTasks += m.dailyTasks.length;
        doneTasks += m.dailyTasks.filter((t) => t.completed).length;
      }
      const pct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;
      const roadmap = await LearningRoadmap.findByIdAndUpdate(
        milestone.roadmapId,
        { $set: { completionPercentage: pct, status: pct === 100 ? 'completed' : 'active' } },
        { returnDocument: 'after' }
      );

      if (allDone) {
        await createNotification({
          userId: req.user._id,
          type: 'learning_milestone',
          title: 'Learning milestone completed',
          message: `Completed "${milestone.title}" (${pct}% of roadmap).`,
          link: '/roadmap'
        });
      }

      return res.json({ milestone, roadmap });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/:roadmapId/progress', requireAuth, validateBody(logProgressSchema), async (req, res, next) => {
    try {
      const roadmap = await LearningRoadmap.findOne({ _id: req.params.roadmapId, userId: req.user._id });
      if (!roadmap) return res.status(404).json({ error: 'Roadmap not found.' });

      const entry = await LearningProgress.create({
        userId: req.user._id,
        roadmapId: roadmap._id,
        ...req.validatedBody
      });

      return res.status(201).json({ progress: entry });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
