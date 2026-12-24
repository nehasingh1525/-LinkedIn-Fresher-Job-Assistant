import { getEnv } from '../config/env.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const env = getEnv();
  // Validate Origin/Referer when present on state-changing cookie requests
  const allowedOrigin = env.CLIENT_ORIGIN;
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin && origin !== allowedOrigin) {
    return res.status(403).json({ error: 'Cross-origin request blocked by CSRF policy.' });
  }
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (refOrigin !== allowedOrigin) {
        return res.status(403).json({ error: 'Cross-origin referer blocked by CSRF policy.' });
      }
    } catch {
      return res.status(403).json({ error: 'Invalid referer header.' });
    }
  }

  // Double-submit CSRF cookie check when both cookies exist
  const csrfCookie = req.cookies?.nextstep_csrf;
  const csrfHeader = req.headers['x-csrf-token'];
  if (csrfCookie && csrfHeader && csrfCookie !== csrfHeader) {
    return res.status(403).json({ error: 'Invalid CSRF token. Refresh the page and try again.' });
  }

  return next();
}
