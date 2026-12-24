import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { csrfProtection } from './middleware/csrf.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
import { getAIConfigurationStatus } from './services/ai/aiProvider.js';
import { isEmailConfigured } from './services/emailService.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createProfileRouter } from './routes/profileRoutes.js';
import { createJobRouter } from './routes/jobRoutes.js';
import { createResumeRouter } from './routes/resumeRoutes.js';
import { createApplicationRouter } from './routes/applicationRoutes.js';
import { createInterviewRouter } from './routes/interviewRoutes.js';
import { createRoadmapRouter } from './routes/roadmapRoutes.js';
import { createAnalyticsRouter } from './routes/analyticsRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createAdminRouter } from './routes/adminRoutes.js';

export function createApp() {
  const env = getEnv();
  const app = express();
  const isTest = env.NODE_ENV === 'test';
  const { apiLimiter, authLimiter, aiLimiter } = createRateLimiters({ isTest });

  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' }
  }));
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(csrfProtection);
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      ai: getAIConfigurationStatus(),
      emailConfigured: isEmailConfigured()
    });
  });

  app.use('/api/auth', createAuthRouter({ authLimiter }));
  app.use('/api/profile', createProfileRouter());
  app.use('/api/jobs', createJobRouter({ aiLimiter }));
  app.use('/api/resumes', createResumeRouter({ aiLimiter }));
  app.use('/api/applications', createApplicationRouter({ aiLimiter }));
  app.use('/api/interviews', createInterviewRouter({ aiLimiter }));
  app.use('/api/roadmaps', createRoadmapRouter({ aiLimiter }));
  app.use('/api', createAnalyticsRouter());
  app.use('/api/notifications', createNotificationRouter());
  app.use('/api/admin', createAdminRouter());

  app.use(errorHandler);
  return app;
}
