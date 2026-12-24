import { AuditLog } from '../models/index.js';
import { redactSensitiveForLog } from '../utils/crypto.js';

export async function recordAudit({ req, action, resourceType = '', resourceId = '', status = 'success', details = {} }) {
  try {
    await AuditLog.create({
      actorUserId: req?.user?._id || null,
      actorRole: req?.user?.role || 'anonymous',
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : '',
      status,
      ip: String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64),
      userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 240),
      details: redactSensitiveForLog(details)
    });
  } catch (err) {
    console.error('AuditLog write failed:', err.message);
  }
}
