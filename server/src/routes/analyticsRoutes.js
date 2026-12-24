import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  Application,
  InterviewReport,
  Job,
  JobMatch,
  LearningProgress,
  LearningRoadmap,
  Resume,
  ResumeVersion,
  SavedJob
} from '../models/index.js';

export function createAnalyticsRouter() {
  const router = Router();

  // Backward-compatible /api/dashboard endpoint
  router.get('/dashboard', requireAuth, async (req, res, next) => {
    try {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);

      const [
        jobsCount,
        discoveredCount,
        savedCount,
        applications,
        matches,
        recentJobs,
        interviewReports
      ] = await Promise.all([
        Job.countDocuments({ owner: req.user._id }),
        Job.countDocuments({ visibility: 'discovered', isExpired: { $ne: true } }),
        SavedJob.countDocuments({ userId: req.user._id, isSaved: true }),
        Application.find({ userId: req.user._id }).lean(),
        JobMatch.find({ userId: req.user._id }).lean(),
        Job.find({ $or: [{ owner: req.user._id }, { visibility: 'discovered' }] })
          .sort({ createdAt: -1 })
          .limit(6)
          .select('title company location status match.score source createdAt')
          .lean(),
        InterviewReport.find({ userId: req.user._id }).lean()
      ]);

      const relevantMatches = matches.filter((m) => m.overallScore >= 50 && m.eligibilityStatus !== 'Not Eligible');
      const highMatches = matches.filter((m) => m.overallScore >= 80 && m.eligibilityStatus !== 'Not Eligible');
      const avgMatchScore = matches.length
        ? Math.round(matches.reduce((s, m) => s + m.overallScore, 0) / matches.length)
        : 0;

      const appliedCount = applications.filter((a) => ['Applied', 'Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received'].includes(a.status)).length;
      const interviewCount = applications.filter((a) => ['Interview Scheduled', 'Interview Completed'].includes(a.status)).length;
      const offerCount = applications.filter((a) => a.status === 'Offer Received').length;
      const rejectionCount = applications.filter((a) => a.status === 'Rejected').length;
      const avgInterviewScore = interviewReports.length
        ? Math.round(interviewReports.reduce((s, r) => s + r.overallScore, 0) / interviewReports.length)
        : 0;

      const dailyRecommendations = await Job.countDocuments({
        $or: [{ owner: req.user._id }, { visibility: 'discovered' }],
        createdAt: { $gte: today }
      });

      return res.json({
        stats: {
          totalJobs: jobsCount + discoveredCount,
          userAnalyzedJobs: jobsCount,
          dailyRecommendations,
          relevantJobs: relevantMatches.length,
          highMatchJobs: highMatches.length,
          savedJobs: savedCount,
          applicationsPrepared: applications.length,
          applicationsSubmitted: appliedCount,
          interviews: interviewCount,
          offersReceived: offerCount,
          rejections: rejectionCount,
          avgMatchScore,
          avgInterviewScore
        },
        recentJobs
      });
    } catch (error) {
      return next(error);
    }
  });

  // Full Career Analytics overview strictly from real DB records
  router.get('/analytics/overview', requireAuth, async (req, res, next) => {
    try {
      const days = Math.min(365, Math.max(7, Number.parseInt(req.query.days, 10) || 90));
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const [
        jobs,
        savedJobs,
        applications,
        matches,
        resumes,
        resumeVersions,
        interviewReports,
        roadmaps,
        learningLogs
      ] = await Promise.all([
        Job.find({ $or: [{ owner: req.user._id }, { visibility: 'discovered' }], createdAt: { $gte: since } }).lean(),
        SavedJob.find({ userId: req.user._id, isSaved: true }).lean(),
        Application.find({ userId: req.user._id, createdAt: { $gte: since } }).lean(),
        JobMatch.find({ userId: req.user._id, computedAt: { $gte: since } }).lean(),
        Resume.find({ userId: req.user._id }).lean(),
        ResumeVersion.find({ userId: req.user._id }).sort({ createdAt: 1 }).lean(),
        InterviewReport.find({ userId: req.user._id, createdAt: { $gte: since } }).sort({ createdAt: 1 }).lean(),
        LearningRoadmap.find({ userId: req.user._id }).lean(),
        LearningProgress.find({ userId: req.user._id, loggedAt: { $gte: since } }).lean()
      ]);

      // 1. Application status distribution
      const statusCounts = {};
      for (const app of applications) {
        statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
      }

      // 2. Application funnel
      const preparedCount = applications.length;
      const submittedCount = applications.filter((a) => a.submissionConfirmed || ['Applied', 'Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received'].includes(a.status)).length;
      const assessmentOrInterviewCount = applications.filter((a) => ['Assessment', 'Interview Scheduled', 'Interview Completed', 'Offer Received'].includes(a.status)).length;
      const offerCount = applications.filter((a) => a.status === 'Offer Received').length;

      const funnel = [
        { stage: 'Discovered Jobs', count: jobs.length },
        { stage: 'Saved Jobs', count: savedJobs.length },
        { stage: 'Applications Prepared', count: preparedCount },
        { stage: 'Applications Submitted', count: submittedCount },
        { stage: 'Interviews / Assessments', count: assessmentOrInterviewCount },
        { stage: 'Offers', count: offerCount }
      ];

      // 3. Weekly & Monthly trends (actual dates)
      const weeklyBuckets = new Map();
      const monthlyBuckets = new Map();
      for (const app of applications) {
        const d = new Date(app.createdAt);
        const weekStart = new Date(d);
        weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
        const weekKey = weekStart.toISOString().slice(0, 10);
        const monthKey = d.toISOString().slice(0, 7);

        const wb = weeklyBuckets.get(weekKey) || { period: weekKey, prepared: 0, submitted: 0 };
        wb.prepared += 1;
        if (app.submissionConfirmed || app.status === 'Applied') wb.submitted += 1;
        weeklyBuckets.set(weekKey, wb);

        const mb = monthlyBuckets.get(monthKey) || { period: monthKey, prepared: 0, submitted: 0 };
        mb.prepared += 1;
        if (app.submissionConfirmed || app.status === 'Applied') mb.submitted += 1;
        monthlyBuckets.set(monthKey, mb);
      }

      // 4. Job source distribution
      const sourceCounts = {};
      for (const j of jobs) {
        const src = j.source || 'manual';
        sourceCounts[src] = (sourceCounts[src] || 0) + 1;
      }

      // 5. Skill demand analytics across discovered + analyzed jobs
      const skillDemandMap = new Map();
      for (const j of jobs) {
        for (const s of (j.requiredSkills || [])) {
          skillDemandMap.set(s, (skillDemandMap.get(s) || 0) + 1);
        }
      }
      const topDemandedSkills = [...skillDemandMap.entries()]
        .map(([skill, count]) => ({ skill, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      // 6. Resume improvement delta
      const baselineAts = resumes.length ? Math.round(resumes.reduce((s, r) => s + (r.atsReport?.overallScore || 0), 0) / resumes.length) : 0;
      const tailoredVersions = resumeVersions.filter((v) => v.createdBy !== 'upload' && typeof v.atsScore === 'number');
      const latestTailoredAts = tailoredVersions.length
        ? Math.round(tailoredVersions.reduce((s, v) => s + v.atsScore, 0) / tailoredVersions.length)
        : baselineAts;

      // 7. Key KPIs
      const avgJobMatchScore = matches.length ? Math.round(matches.reduce((s, m) => s + m.overallScore, 0) / matches.length) : 0;
      const avgInterviewScore = interviewReports.length
        ? Math.round(interviewReports.reduce((s, r) => s + r.overallScore, 0) / interviewReports.length)
        : 0;
      const interviewConversionRate = submittedCount > 0 ? Math.round((assessmentOrInterviewCount / submittedCount) * 100) : 0;
      const totalLearningHours = Number(learningLogs.reduce((s, l) => s + (l.hoursLogged || 0), 0).toFixed(1));
      const avgRoadmapCompletion = roadmaps.length
        ? Math.round(roadmaps.reduce((s, r) => s + (r.completionPercentage || 0), 0) / roadmaps.length)
        : 0;

      return res.json({
        periodDays: days,
        kpis: {
          totalJobsDiscovered: jobs.length,
          relevantJobs: matches.filter((m) => m.overallScore >= 50 && m.eligibilityStatus !== 'Not Eligible').length,
          savedJobs: savedJobs.length,
          applicationsPrepared: preparedCount,
          applicationsSubmitted: submittedCount,
          interviewsScheduled: applications.filter((a) => a.status === 'Interview Scheduled').length,
          offersReceived: offerCount,
          rejections: applications.filter((a) => a.status === 'Rejected').length,
          avgJobMatchScore,
          resumeImprovementScore: latestTailoredAts - baselineAts,
          baselineAtsScore: baselineAts,
          tailoredAtsScore: latestTailoredAts,
          interviewPerformance: avgInterviewScore,
          interviewConversionRate,
          totalLearningHours,
          avgRoadmapCompletion
        },
        funnel,
        weeklyTrend: [...weeklyBuckets.values()].sort((a, b) => a.period.localeCompare(b.period)),
        monthlyTrend: [...monthlyBuckets.values()].sort((a, b) => a.period.localeCompare(b.period)),
        sourceDistribution: Object.entries(sourceCounts).map(([source, count]) => ({ source, count })),
        statusDistribution: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        skillDemand: topDemandedSkills,
        matchDistribution: matches.map((m) => ({
          score: m.overallScore,
          eligibilityStatus: m.eligibilityStatus,
          computedAt: m.computedAt
        })),
        interviewTrend: interviewReports.map((r) => ({
          date: new Date(r.createdAt).toISOString().slice(0, 10),
          score: r.overallScore
        })),
        careerProgress: {
          resumesUploaded: resumes.length,
          tailoredDrafts: tailoredVersions.length,
          interviewsCompleted: interviewReports.length,
          roadmapsActive: roadmaps.length,
          learningHours: totalLearningHours
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
