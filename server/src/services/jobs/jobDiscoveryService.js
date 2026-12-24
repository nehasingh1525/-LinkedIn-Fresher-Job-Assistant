import { Job, JobSource } from '../../models/index.js';
import { getEnv } from '../../config/env.js';
import { sha256 } from '../../utils/crypto.js';
import { normalizeText, includesPhrase, splitList } from '../../utils/skills.js';
import { analyzeJobDescriptionDeterministic } from '../ai/jobDescriptionAnalyzer.js';

function stripHtml(html = '') {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeJobFingerprint({ title, company, description }) {
  return sha256(`${normalizeText(title)}|${normalizeText(company)}|${normalizeText(description)}`);
}

async function fetchJsonWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status} from job source`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reusable Provider Interface:
 * Every provider returns normalized job objects without touching core discovery logic.
 */
export const jobProviders = {
  // Public official Remotive remote jobs API
  remotive: {
    requiresCredentials: false,
    async fetchJobs(source) {
      const env = getEnv();
      const query = encodeURIComponent(source.config?.defaultQuery || 'software developer');
      const data = await fetchJsonWithTimeout(`https://remotive.com/api/remote-jobs?search=${query}&limit=25`, env.JOB_FEED_TIMEOUT_MS);
      return (data.jobs || []).map((item) => ({
        externalId: String(item.id),
        title: item.title,
        company: item.company_name || 'Company not specified',
        location: item.candidate_required_location || 'Remote',
        workMode: 'remote',
        employmentType: /intern/i.test(item.job_type || item.title) ? 'internship' : 'full-time',
        salaryText: item.salary || '',
        description: stripHtml(item.description || ''),
        sourceUrl: item.url || '',
        postedAt: item.publication_date ? new Date(item.publication_date) : new Date()
      }));
    }
  },

  // Public Arbeitnow job board API
  arbeitnow: {
    requiresCredentials: false,
    async fetchJobs() {
      const env = getEnv();
      const data = await fetchJsonWithTimeout('https://www.arbeitnow.com/api/job-board-api', env.JOB_FEED_TIMEOUT_MS);
      return (data.data || []).slice(0, 25).map((item) => ({
        externalId: String(item.slug),
        title: item.title,
        company: item.company_name || 'Company not specified',
        location: item.location || (item.remote ? 'Remote' : 'Not specified'),
        workMode: item.remote ? 'remote' : 'onsite',
        employmentType: /intern/i.test(item.title) ? 'internship' : 'full-time',
        salaryText: '',
        description: stripHtml(item.description || ''),
        sourceUrl: item.url || '',
        postedAt: item.created_at ? new Date(item.created_at * 1000) : new Date()
      }));
    }
  },

  // Official Greenhouse Employer Career-Page Public Board API
  greenhouse: {
    requiresCredentials: false,
    async fetchJobs(source) {
      const env = getEnv();
      const token = source.config?.boardToken;
      if (!token) throw new Error('Greenhouse source requires config.boardToken (e.g. company board slug).');
      const data = await fetchJsonWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`, env.JOB_FEED_TIMEOUT_MS);
      return (data.jobs || []).slice(0, 30).map((item) => ({
        externalId: String(item.id),
        title: item.title,
        company: source.name,
        location: item.location?.name || 'Not specified',
        description: stripHtml(item.content || item.title),
        sourceUrl: item.absolute_url || '',
        postedAt: item.updated_at ? new Date(item.updated_at) : new Date()
      }));
    }
  },

  // Official Lever Employer Career-Page Public API
  lever: {
    requiresCredentials: false,
    async fetchJobs(source) {
      const env = getEnv();
      const token = source.config?.boardToken;
      if (!token) throw new Error('Lever source requires config.boardToken.');
      const data = await fetchJsonWithTimeout(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`, env.JOB_FEED_TIMEOUT_MS);
      return (Array.isArray(data) ? data : []).slice(0, 30).map((item) => ({
        externalId: String(item.id),
        title: item.text,
        company: source.name,
        location: item.categories?.location || 'Not specified',
        employmentType: /intern/i.test(item.categories?.commitment || item.text) ? 'internship' : 'full-time',
        description: stripHtml(item.descriptionPlain || item.description || ''),
        sourceUrl: item.hostedUrl || '',
        postedAt: item.createdAt ? new Date(item.createdAt) : new Date()
      }));
    }
  },

  // Licensed Adzuna Job Search API (requires ADZUNA_APP_ID & ADZUNA_APP_KEY)
  adzuna: {
    requiresCredentials: true,
    async fetchJobs(source) {
      const env = getEnv();
      if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) {
        const err = new Error('Adzuna API requires ADZUNA_APP_ID and ADZUNA_APP_KEY in server/.env.');
        err.status = 503;
        throw err;
      }
      const country = source.config?.country || env.ADZUNA_COUNTRY || 'in';
      const what = encodeURIComponent(source.config?.defaultQuery || 'software engineer fresher');
      const url = `https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?app_id=${encodeURIComponent(env.ADZUNA_APP_ID)}&app_key=${encodeURIComponent(env.ADZUNA_APP_KEY)}&results_per_page=25&what=${what}`;
      const data = await fetchJsonWithTimeout(url, env.JOB_FEED_TIMEOUT_MS);
      return (data.results || []).map((item) => ({
        externalId: String(item.id),
        title: item.title,
        company: item.company?.display_name || 'Company not specified',
        location: item.location?.display_name || 'Not specified',
        salaryMin: item.salary_min || null,
        salaryMax: item.salary_max || null,
        salaryCurrency: country === 'in' ? 'INR' : 'USD',
        description: stripHtml(item.description || ''),
        sourceUrl: item.redirect_url || '',
        postedAt: item.created ? new Date(item.created) : new Date()
      }));
    }
  }
};

export async function ensureDefaultJobSources() {
  const defaults = [
    { name: 'Manual LinkedIn Submissions', slug: 'linkedin_manual', providerType: 'manual_linkedin', isEnabled: true, requiresCredentials: false },
    { name: 'Remotive Remote Jobs API', slug: 'remotive', providerType: 'remotive', isEnabled: true, requiresCredentials: false, config: { defaultQuery: 'software' } },
    { name: 'Arbeitnow Job Board API', slug: 'arbeitnow', providerType: 'arbeitnow', isEnabled: true, requiresCredentials: false },
    { name: 'Adzuna Licensed API', slug: 'adzuna', providerType: 'adzuna', isEnabled: false, requiresCredentials: true, config: { country: 'in', defaultQuery: 'junior software developer' } }
  ];
  for (const def of defaults) {
    await JobSource.updateOne({ slug: def.slug }, { $setOnInsert: def }, { upsert: true });
  }
}

export async function syncJobSource(sourceId) {
  const source = await JobSource.findById(sourceId);
  if (!source) {
    const err = new Error('Job source not found.');
    err.status = 404;
    throw err;
  }
  if (!source.isEnabled) {
    const err = new Error('Job source is disabled.');
    err.status = 400;
    throw err;
  }
  const adapter = jobProviders[source.providerType];
  if (!adapter) {
    return { source, ingested: 0, skippedDuplicates: 0, message: 'Manual source does not auto-sync.' };
  }

  let ingested = 0;
  let skippedDuplicates = 0;

  try {
    const rawJobs = await adapter.fetchJobs(source);
    for (const raw of rawJobs) {
      if (!raw.title || !raw.description || raw.description.length < 30) continue;
      const parsed = analyzeJobDescriptionDeterministic({
        title: raw.title,
        location: raw.location || '',
        description: raw.description
      });
      const fingerprint = computeJobFingerprint({
        title: raw.title,
        company: raw.company,
        description: raw.description
      });

      const exists = await Job.exists({ owner: null, fingerprint });
      if (exists) {
        skippedDuplicates += 1;
        continue;
      }

      await Job.create({
        owner: null,
        visibility: 'discovered',
        title: String(raw.title).slice(0, 200),
        company: String(raw.company || 'Company not specified').slice(0, 200),
        location: String(raw.location || 'Not specified').slice(0, 200),
        workMode: raw.workMode || parsed.workMode,
        employmentType: raw.employmentType || parsed.employmentType,
        experienceLevel: parsed.experienceLevel,
        minExperienceYears: parsed.minExperienceYears,
        maxExperienceYears: parsed.maxExperienceYears,
        graduationYears: parsed.graduationYears,
        salaryMin: raw.salaryMin ?? null,
        salaryMax: raw.salaryMax ?? null,
        salaryCurrency: raw.salaryCurrency || '',
        salaryText: raw.salaryText || parsed.salaryText || '',
        description: String(raw.description).slice(0, 20000),
        requiredSkills: parsed.requiredSkills,
        preferredSkills: parsed.preferredSkills,
        source: source.slug,
        sourceId: source._id,
        externalId: raw.externalId || '',
        sourceUrl: raw.sourceUrl || '',
        fingerprint,
        postedAt: raw.postedAt || new Date()
      });
      ingested += 1;
    }

    source.lastSyncedAt = new Date();
    source.lastSyncStatus = 'success';
    source.jobsIngestedCount += ingested;
    source.errorMessage = '';
    await source.save();

    return { source, ingested, skippedDuplicates };
  } catch (error) {
    source.lastSyncedAt = new Date();
    source.lastSyncStatus = 'failed';
    source.errorMessage = error.message;
    await source.save();
    throw error;
  }
}

export function scoreJobRecommendation(job, profile = {}) {
  const reasons = [];
  let score = 0;

  const candidateSkills = [...new Set([
    ...splitList(profile.technicalSkills),
    ...splitList(profile.programmingLanguages)
  ])];
  const jobSkills = job.requiredSkills || [];
  const matchedSkills = jobSkills.filter((js) =>
    candidateSkills.some((cs) => normalizeText(cs) === normalizeText(js))
  );

  if (matchedSkills.length) {
    const skillPts = Math.min(40, matchedSkills.length * 12);
    score += skillPts;
    reasons.push(`Matches your skills: ${matchedSkills.slice(0, 4).join(', ')}`);
  }

  const preferredRoles = splitList(profile.preferredRoles);
  if (preferredRoles.some((r) => includesPhrase(`${job.title} ${job.description}`, r))) {
    score += 20;
    reasons.push('Matches your preferred target role');
  }

  const prefLocs = splitList(profile.preferredLocations);
  if (job.workMode === 'remote' || prefLocs.some((l) => includesPhrase(job.location || '', l))) {
    score += 15;
    reasons.push(job.workMode === 'remote' ? 'Remote friendly' : `Location fits (${job.location})`);
  }

  const isFresherProfile = (profile.candidateType || 'fresher') === 'fresher' || Number(profile.yearsOfExperience || 0) <= 1;
  if (isFresherProfile && ['fresher', 'entry-level'].includes(job.experienceLevel)) {
    score += 15;
    reasons.push('Fresher / entry-level role');
  }

  if (profile.graduationYear && job.graduationYears?.includes(Number(profile.graduationYear))) {
    score += 10;
    reasons.push(`Mentions your graduation batch (${profile.graduationYear})`);
  }

  const empPrefs = profile.employmentPreferences || [];
  if (empPrefs.includes(job.employmentType)) {
    score += 5;
  }

  return { recommendationScore: Math.min(100, score), recommendationReasons: reasons };
}
