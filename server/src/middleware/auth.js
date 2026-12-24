import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { getEnv } from '../config/env.js';
import { generateRandomToken } from '../utils/crypto.js';

export function issueSessionToken(user, req, res) {
  const env = getEnv();
  const tokenId = generateRandomToken(16);
  const expiresInMs = 7 * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + expiresInMs);

  const token = jwt.sign(
    { userId: user._id.toString(), role: user.role || 'candidate', tokenId },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  // Maintain active session list (cap at 10 recent sessions)
  user.sessions = (user.sessions || [])
    .filter((s) => !s.revokedAt && s.expiresAt > new Date())
    .slice(-9);
  user.sessions.push({
    tokenId,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
    ip: String(req.ip || req.socket?.remoteAddress || '').slice(0, 64),
    createdAt: new Date(),
    lastUsedAt: new Date(),
    expiresAt
  });
  user.lastActiveAt = new Date();

  res.cookie('session', token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: expiresInMs
  });

  // Non-HttpOnly CSRF token readable by SPA for double-submit protection
  const csrfToken = generateRandomToken(24);
  res.cookie('nextstep_csrf', csrfToken, {
    httpOnly: false,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: expiresInMs
  });

  return { tokenId, csrfToken };
}

export function clearSessionCookies(res) {
  const env = getEnv();
  const opts = { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production' };
  res.clearCookie('session', opts);
  res.clearCookie('nextstep_csrf', { sameSite: 'lax', secure: env.NODE_ENV === 'production' });
}

export async function requireAuth(req, res, next) {
  try {
    const env = getEnv();
    const token = req.cookies?.session;
    if (!token) {
      return res.status(401).json({ error: 'Please sign in to continue.' });
    }
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ error: 'Your session is no longer valid. Please sign in again.' });
    }
    if (user.isActive === false) {
      clearSessionCookies(res);
      return res.status(403).json({ error: 'Your account has been suspended. Contact support.' });
    }
    if (decoded.tokenId && Array.isArray(user.sessions) && user.sessions.length > 0) {
      const sessionRec = user.sessions.find((s) => s.tokenId === decoded.tokenId);
      if (sessionRec && sessionRec.revokedAt) {
        clearSessionCookies(res);
        return res.status(401).json({ error: 'This session was revoked. Please sign in again.' });
      }
      if (!sessionRec && user.sessions.some((s) => s.revokedAt)) {
        // Session may have been purged via "revoke all other sessions"
        const hasAnyActive = user.sessions.some((s) => !s.revokedAt && s.expiresAt > new Date());
        if (hasAnyActive) {
          clearSessionCookies(res);
          return res.status(401).json({ error: 'This session is no longer active. Please sign in again.' });
        }
      }
    }
    req.user = user;
    req.sessionTokenId = decoded.tokenId || null;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }
    return next(error);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    }
    return next();
  };
}

export const requireAdmin = requireRole('admin');
