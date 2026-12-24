import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Interview, InterviewAnswer, InterviewQuestion, InterviewReport, InterviewSession, Job } from '../models/index.js';
import { getOrCreateCandidateProfile } from '../services/profileService.js';
import {
  buildInterviewReport,
  evaluateInterviewAnswer,
  generateInterviewQuestions,
  selectDynamicCategories
} from '../services/ai/interviewService.js';
import { createNotification } from '../services/notificationService.js';

const createInterviewSchema = z.object({
  jobId: z.string().nullable().optional(),
  role: z.string().min(2).max(150),
  company: z.string().max(150).optional().default(''),
  interviewType: z.enum(['technical', 'dsa', 'hr', 'behavioral', 'project', 'system_design', 'mixed']).default('mixed'),
  difficulty: z.enum(['fresher', 'easy', 'medium', 'hard']).default('fresher'),
  durationMinutes: z.number().int().min(10).max(90).default(20),
  mode: z.enum(['text', 'voice']).default('text'),
  categories: z.array(z.string()).optional()
});

const answerSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().max(12000).optional().default(''),
  codeSubmission: z.string().max(12000).optional().default('')
});

export function createInterviewRouter({ aiLimiter }) {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const [interviews, sessions, reports] = await Promise.all([
        Interview.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean(),
        InterviewSession.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean(),
        InterviewReport.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean()
      ]);
      return res.json({ interviews, sessions, reports });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sessions', requireAuth, aiLimiter, validateBody(createInterviewSchema), async (req, res, next) => {
    try {
      const { jobId, role, company, interviewType, difficulty, durationMinutes, mode, categories } = req.validatedBody;
      let job = null;
      if (jobId) {
        job = await Job.findOne({ _id: jobId, $or: [{ owner: req.user._id }, { visibility: 'discovered' }] });
      }
      const cp = await getOrCreateCandidateProfile(req.user);
      const selectedCategories = categories?.length
        ? categories
        : selectDynamicCategories({ job, interviewType, profile: cp });

      const interview = await Interview.create({
        userId: req.user._id,
        jobId: job?._id || null,
        title: `${role}${company ? ` @ ${company}` : ''} (${interviewType})`,
        company: company || job?.company || '',
        role,
        interviewType,
        difficulty,
        categories: selectedCategories,
        durationMinutes,
        mode
      });

      const { questions: generated } = await generateInterviewQuestions({
        userId: req.user._id,
        job,
        role,
        interviewType,
        difficulty,
        categories: selectedCategories,
        durationMinutes,
        profile: cp
      });

      const session = await InterviewSession.create({
        interviewId: interview._id,
        userId: req.user._id,
        status: 'in_progress',
        totalQuestions: generated.length
      });

      const questionDocs = await InterviewQuestion.insertMany(
        generated.map((q, idx) => ({
          sessionId: session._id,
          userId: req.user._id,
          category: q.category,
          difficulty,
          questionText: q.questionText,
          expectedTopics: q.expectedTopics || [],
          codingPrompt: {
            isCoding: Boolean(q.isCoding),
            language: 'javascript',
            functionName: q.functionName || '',
            starterCode: q.starterCode || '',
            testCases: q.testCases || []
          },
          orderIndex: idx
        }))
      );

      return res.status(201).json({ interview, session, questions: questionDocs });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/sessions/:sessionId', requireAuth, async (req, res, next) => {
    try {
      const session = await InterviewSession.findOne({ _id: req.params.sessionId, userId: req.user._id });
      if (!session) return res.status(404).json({ error: 'Interview session not found.' });
      const [interview, questions, answers, report] = await Promise.all([
        Interview.findById(session.interviewId),
        InterviewQuestion.find({ sessionId: session._id }).sort({ orderIndex: 1 }),
        InterviewAnswer.find({ sessionId: session._id }),
        InterviewReport.findOne({ sessionId: session._id })
      ]);
      return res.json({ interview, session, questions, answers, report });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sessions/:sessionId/answer', requireAuth, aiLimiter, validateBody(answerSchema), async (req, res, next) => {
    try {
      const session = await InterviewSession.findOne({ _id: req.params.sessionId, userId: req.user._id });
      if (!session) return res.status(404).json({ error: 'Interview session not found.' });

      const question = await InterviewQuestion.findOne({ _id: req.validatedBody.questionId, sessionId: session._id, userId: req.user._id });
      if (!question) return res.status(404).json({ error: 'Interview question not found.' });

      const { answerText, codeSubmission } = req.validatedBody;
      if (!answerText.trim() && !codeSubmission.trim()) {
        return res.status(400).json({ error: 'Provide an answer or code submission before evaluating.' });
      }

      const { testResults, evaluation } = await evaluateInterviewAnswer({
        userId: req.user._id,
        question,
        answerText,
        codeSubmission
      });

      const answer = await InterviewAnswer.findOneAndUpdate(
        { sessionId: session._id, questionId: question._id },
        {
          $set: {
            userId: req.user._id,
            answerText,
            codeSubmission,
            testResults,
            evaluation,
            followUpQuestionText: evaluation.followUpQuestionText || ''
          }
        },
        { upsert: true, returnDocument: 'after' }
      );

      let followUpQuestion = null;
      if (evaluation.followUpQuestionText && !question.isFollowUp) {
        const existingFollowUp = await InterviewQuestion.findOne({ sessionId: session._id, parentQuestionId: question._id });
        if (!existingFollowUp) {
          followUpQuestion = await InterviewQuestion.create({
            sessionId: session._id,
            userId: req.user._id,
            category: question.category,
            difficulty: question.difficulty,
            questionText: evaluation.followUpQuestionText,
            expectedTopics: question.expectedTopics,
            orderIndex: question.orderIndex + 0.5,
            isFollowUp: true,
            parentQuestionId: question._id
          });
          session.totalQuestions += 1;
        }
      }

      session.currentQuestionIndex = Math.min(session.totalQuestions, session.currentQuestionIndex + 1);
      await session.save();

      return res.json({ answer, followUpQuestion, session });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/sessions/:sessionId/complete', requireAuth, async (req, res, next) => {
    try {
      const session = await InterviewSession.findOne({ _id: req.params.sessionId, userId: req.user._id });
      if (!session) return res.status(404).json({ error: 'Interview session not found.' });

      const [interview, questions, answers] = await Promise.all([
        Interview.findById(session.interviewId),
        InterviewQuestion.find({ sessionId: session._id }).sort({ orderIndex: 1 }),
        InterviewAnswer.find({ sessionId: session._id })
      ]);

      const reportData = buildInterviewReport({ session, interview, questions, answers });
      const report = await InterviewReport.findOneAndUpdate(
        { sessionId: session._id },
        { $set: reportData },
        { upsert: true, returnDocument: 'after' }
      );

      session.status = 'completed';
      session.completedAt = new Date();
      session.overallScore = report.overallScore;
      await session.save();

      await createNotification({
        userId: req.user._id,
        type: 'interview_prep',
        title: 'Mock interview report ready',
        message: `You scored ${report.overallScore}/100 in "${interview.title}". Review topic breakdown and practice hints.`,
        link: '/interview'
      });

      return res.json({ session, report });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
