import { rateLimit } from 'express-rate-limit';

export function createRateLimiters({ isTest = false } = {}) {
  const noop = (_req, _res, next) => next();

  const apiLimiter = isTest
    ? noop
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 400,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many requests. Please slow down and try again shortly.' }
      });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 100 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait 15 minutes and try again.' }
  });

  const aiLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: isTest ? 100 : 35,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI generation rate limit reached. Please wait a few minutes before retrying.' }
  });

  return { apiLimiter, authLimiter, aiLimiter };
}
