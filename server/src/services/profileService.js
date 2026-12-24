import { CandidateProfile, Resume, User } from '../models/index.js';
import { sanitizeText } from '../utils/crypto.js';

export function safeProfileResponse(user, candidateProfile) {
  const base = user.profile?.toObject ? user.profile.toObject() : { ...(user.profile || {}) };
  delete base.resumeData;
  delete base.resumeText;

  if (!candidateProfile) return base;
  const cp = candidateProfile.toObject ? candidateProfile.toObject() : { ...candidateProfile };
  return {
    ...base,
    ...cp,
    resumeName: base.resumeName || '',
    _id: undefined,
    userId: undefined
  };
}

export async function getOrCreateCandidateProfile(user) {
  let cp = await CandidateProfile.findOne({ userId: user._id });
  if (!cp) {
    const p = user.profile || {};
    cp = await CandidateProfile.create({
      userId: user._id,
      fullName: p.fullName || '',
      email: p.email || user.email,
      phone: p.phone || '',
      college: p.college || '',
      degree: p.degree || '',
      branch: p.branch || '',
      graduationYear: p.graduationYear || '',
      score: p.score || '',
      technicalSkills: p.technicalSkills || '',
      programmingLanguages: p.programmingLanguages || '',
      projects: p.projects || '',
      preferredRoles: p.preferredRoles || '',
      preferredLocations: p.preferredLocations || '',
      expectedSalary: p.expectedSalary || ''
    });
  }
  return cp;
}

export async function getActiveResumeText(user, candidateProfile) {
  if (candidateProfile?.activeResumeId) {
    const resume = await Resume.findOne({ _id: candidateProfile.activeResumeId, userId: user._id });
    if (resume?.rawText) return { resume, resumeText: resume.rawText };
  }
  const primary = await Resume.findOne({ userId: user._id, isPrimary: true }).sort({ updatedAt: -1 });
  if (primary?.rawText) return { resume: primary, resumeText: primary.rawText };
  return { resume: null, resumeText: user.profile?.resumeText || '' };
}

export async function syncProfileFields(user, payload) {
  const cp = await getOrCreateCandidateProfile(user);

  const stringFields = [
    'fullName', 'email', 'phone', 'currentLocation', 'headline', 'summary',
    'linkedinUrl', 'githubUrl', 'portfolioUrl', 'college', 'degree', 'branch',
    'graduationYear', 'score', 'technicalSkills', 'programmingLanguages',
    'softSkills', 'projects', 'preferredRoles', 'preferredLocations', 'expectedSalary'
  ];

  for (const key of stringFields) {
    if (payload[key] !== undefined) {
      const clean = sanitizeText(payload[key], 5000);
      cp[key] = clean;
      if (key in user.profile) {
        user.profile[key] = clean;
      }
    }
  }

  if (payload.candidateType !== undefined) cp.candidateType = payload.candidateType;
  if (payload.yearsOfExperience !== undefined) cp.yearsOfExperience = Number(payload.yearsOfExperience) || 0;
  if (payload.openToRelocation !== undefined) cp.openToRelocation = Boolean(payload.openToRelocation);
  if (Array.isArray(payload.certifications)) cp.certifications = payload.certifications.map((c) => sanitizeText(c, 200)).filter(Boolean);
  if (Array.isArray(payload.employmentPreferences)) cp.employmentPreferences = payload.employmentPreferences;
  if (Array.isArray(payload.workModePreferences)) cp.workModePreferences = payload.workModePreferences;
  if (Array.isArray(payload.structuredProjects)) cp.structuredProjects = payload.structuredProjects;
  if (Array.isArray(payload.workHistory)) cp.workHistory = payload.workHistory;
  if (Array.isArray(payload.educationHistory)) cp.educationHistory = payload.educationHistory;

  await Promise.all([cp.save(), user.save()]);
  return safeProfileResponse(user, cp);
}
