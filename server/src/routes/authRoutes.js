import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, DEFAULT_MATCH_WEIGHTS } from '../models/index.js';
import { getEnv } from '../config/env.js';
import { clearSessionCookies, issueSessionToken, requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { recordAudit } from '../middleware/audit.js';
import { generateRandomToken, sha256 } from '../utils/crypto.js';
import { getOrCreateCandidateProfile, safeProfileResponse } from '../services/profileService.js';
import { isEmailConfigured, sendEmail } from '../services/emailService.js';

const registerSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(10, 'Password must be at least 10 characters.'),
  fullName: z.string().max(120).optional().default('')
});

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.')
});

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address.')
});

const resetSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(10, 'Password must be at least 10 characters.')
});

const weightsSchema = z.object({
  technicalSkills: z.number().min(0).max(100),
  education: z.number().min(0).max(100),
  experience: z.number().min(0).max(100),
  projects: z.number().min(0).max(100),
  jobRoleRelevance: z.number().min(0).max(100),
  location: z.number().min(0).max(100),
  graduationYear: z.number().min(0).max(100),
  resumeRelevance: z.number().min(0).max(100)
});

export function createAuthRouter({ authLimiter }) {
  const router = Router();

  router.post('/register', authLimiter, validateBody(registerSchema), async (req, res, next) => {
    try {
      const env = getEnv();
      const email = req.validatedBody.email.toLowerCase().trim();
      const exists = await User.exists({ email });
      if (exists) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const verifyToken = generateRandomToken(24);
      const role = env.ADMIN_EMAIL && env.ADMIN_EMAIL.toLowerCase() === email ? 'admin' : 'candidate';

      const user = new User({
        email,
        passwordHash: await bcrypt.hash(req.validatedBody.password, 12),
        role,
        verificationTokenHash: sha256(verifyToken),
        verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        profile: { email, fullName: req.validatedBody.fullName || '' }
      });

      issueSessionToken(user, req, res);
      await user.save();
      const cp = await getOrCreateCandidateProfile(user);

      if (isEmailConfigured()) {
        const verifyUrl = `${env.APP_BASE_URL}/verify-email?token=${verifyToken}`;
        await sendEmail({
          to: user.email,
          subject: 'Verify your NextStep email',
          text: `Welcome to NextStep! Verify your email: ${verifyUrl}`
        }).catch(() => {});
      }

      await recordAudit({ req: { ...req, user }, action: 'auth.register', resourceType: 'User', resourceId: user._id });

      return res.status(201).json({
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          matchingWeights: user.matchingWeights || DEFAULT_MATCH_WEIGHTS,
          notificationPreferences: user.notificationPreferences,
          profile: safeProfileResponse(user, cp)
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
    try {
      const email = req.validatedBody.email.toLowerCase().trim();
      const user = await User.findOne({ email });
      if (!user || !(await bcrypt.compare(req.validatedBody.password, user.passwordHash))) {
        await recordAudit({ req, action: 'auth.login_failed', status: 'denied', details: { email } });
        return res.status(401).json({ error: 'Email or password is incorrect.' });
      }
      if (user.isActive === false) {
        return res.status(403).json({ error: 'Your account has been suspended.' });
      }

      issueSessionToken(user, req, res);
      await user.save();
      const cp = await getOrCreateCandidateProfile(user);
      await recordAudit({ req: { ...req, user }, action: 'auth.login', resourceType: 'User', resourceId: user._id });

      return res.json({
        user: {
          id: user._id,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          matchingWeights: user.matchingWeights || DEFAULT_MATCH_WEIGHTS,
          notificationPreferences: user.notificationPreferences,
          profile: safeProfileResponse(user, cp)
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/logout', async (req, res) => {
    clearSessionCookies(res);
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const cp = await getOrCreateCandidateProfile(req.user);
      return res.json({
        user: {
          id: req.user._id,
          email: req.user.email,
          role: req.user.role,
          emailVerified: req.user.emailVerified,
          matchingWeights: req.user.matchingWeights || DEFAULT_MATCH_WEIGHTS,
          notificationPreferences: req.user.notificationPreferences,
          profile: safeProfileResponse(req.user, cp)
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/request-verification', requireAuth, authLimiter, async (req, res, next) => {
    try {
      const env = getEnv();
      const token = generateRandomToken(24);
      req.user.verificationTokenHash = sha256(token);
      req.user.verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await req.user.save();

      if (isEmailConfigured()) {
        const verifyUrl = `${env.APP_BASE_URL}/verify-email?token=${token}`;
        await sendEmail({
          to: req.user.email,
          subject: 'Verify your NextStep account',
          text: `Verify your email address by visiting: ${verifyUrl}`
        });
        return res.json({ ok: true, emailSent: true, message: 'Verification email sent.' });
      }
      return res.json({
        ok: true,
        emailSent: false,
        message: 'SMTP is not configured; verification token created.',
        ...(env.NODE_ENV !== 'production' ? { devVerificationToken: token } : {})
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/verify-email', validateBody(z.object({ token: z.string().min(10) })), async (req, res, next) => {
    try {
      const hash = sha256(req.validatedBody.token);
      const user = await User.findOne({
        verificationTokenHash: hash,
        verificationExpiresAt: { $gt: new Date() }
      });
      if (!user) {
        return res.status(400).json({ error: 'Verification link is invalid or expired.' });
      }
      user.emailVerified = true;
      user.verificationTokenHash = null;
      user.verificationExpiresAt = null;
      await user.save();
      return res.json({ ok: true, emailVerified: true });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/forgot-password', authLimiter, validateBody(forgotSchema), async (req, res, next) => {
    try {
      const env = getEnv();
      const user = await User.findOne({ email: req.validatedBody.email.toLowerCase().trim() });
      let devResetToken;
      if (user) {
        const token = generateRandomToken(24);
        user.resetTokenHash = sha256(token);
        user.resetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
        await user.save();
        if (isEmailConfigured()) {
          const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${token}`;
          await sendEmail({
            to: user.email,
            subject: 'Reset your NextStep password',
            text: `Reset your password (valid for 1 hour): ${resetUrl}`
          }).catch(() => {});
        } else if (env.NODE_ENV !== 'production') {
          devResetToken = token;
        }
      }
      return res.json({
        ok: true,
        message: 'If an account matches that email, password reset instructions have been prepared.',
        ...(devResetToken ? { devResetToken } : {})
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/reset-password', authLimiter, validateBody(resetSchema), async (req, res, next) => {
    try {
      const hash = sha256(req.validatedBody.token);
      const user = await User.findOne({
        resetTokenHash: hash,
        resetExpiresAt: { $gt: new Date() }
      });
      if (!user) {
        return res.status(400).json({ error: 'Password reset token is invalid or expired.' });
      }
      user.passwordHash = await bcrypt.hash(req.validatedBody.password, 12);
      user.resetTokenHash = null;
      user.resetExpiresAt = null;
      // Revoke all existing sessions on password reset
      user.sessions = (user.sessions || []).map((s) => ({ ...s.toObject(), revokedAt: new Date() }));
      await user.save();
      await recordAudit({ req: { ...req, user }, action: 'auth.password_reset', resourceType: 'User', resourceId: user._id });
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/sessions', requireAuth, (req, res) => {
    const active = (req.user.sessions || [])
      .filter((s) => !s.revokedAt && s.expiresAt > new Date())
      .map((s) => ({
        tokenId: s.tokenId,
        userAgent: s.userAgent,
        ip: s.ip,
        createdAt: s.createdAt,
        lastUsedAt: s.lastUsedAt,
        current: s.tokenId === req.sessionTokenId
      }));
    return res.json({ sessions: active });
  });

  router.delete('/sessions/:tokenId', requireAuth, async (req, res, next) => {
    try {
      const session = (req.user.sessions || []).find((s) => s.tokenId === req.params.tokenId);
      if (!session) return res.status(404).json({ error: 'Session not found.' });
      session.revokedAt = new Date();
      await req.user.save();
      if (req.params.tokenId === req.sessionTokenId) {
        clearSessionCookies(res);
      }
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/matching-weights', requireAuth, validateBody(weightsSchema), async (req, res, next) => {
    try {
      const total = Object.values(req.validatedBody).reduce((a, b) => a + b, 0);
      if (total <= 0) {
        return res.status(400).json({ error: 'At least one matching weight must be greater than zero.' });
      }
      req.user.matchingWeights = req.validatedBody;
      await req.user.save();
      return res.json({ matchingWeights: req.user.matchingWeights });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/notification-preferences', requireAuth, async (req, res, next) => {
    try {
      const allowed = ['inApp', 'email', 'newJobs', 'interviews', 'followUps', 'learning'];
      for (const k of allowed) {
        if (typeof req.body[k] === 'boolean') {
          req.user.notificationPreferences[k] = req.body[k];
        }
      }
      await req.user.save();
      return res.json({ notificationPreferences: req.user.notificationPreferences });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
