import crypto from 'node:crypto';

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateRandomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sanitizeText(value = '', maxLength = 5000) {
  return String(value ?? '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeFilename(filename = 'resume.pdf') {
  return String(filename || 'resume.pdf')
    .replace(/[^\x20-\x7E]/g, '-')
    .replace(/[\r\n"\\/:*?<>|]/g, '_')
    .trim()
    .slice(0, 180) || 'resume.pdf';
}

export function redactSensitiveForLog(obj = {}) {
  const blocked = new Set(['password', 'passwordHash', 'token', 'resumeData', 'resumeText', 'rawText', 'coverLetter', 'recruiterMessage', 'hrEmail', 'referralRequest']);
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (blocked.has(k)) {
      out[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = redactSensitiveForLog(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
