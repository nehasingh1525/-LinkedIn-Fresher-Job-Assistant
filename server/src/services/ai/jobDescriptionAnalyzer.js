import { z } from 'zod';
import { extractSkillsFromText, includesPhrase, normalizeText } from '../../utils/skills.js';
import { generateStructuredJSON, getAIConfigurationStatus, wrapUntrustedInput } from './aiProvider.js';

const aiAnalysisSchema = z.object({
  requiredSkills: z.array(z.string()).default([]),
  preferredSkills: z.array(z.string()).default([]),
  workMode: z.enum(['remote', 'hybrid', 'onsite', 'unspecified']).default('unspecified'),
  employmentType: z.enum(['full-time', 'internship', 'part-time', 'contract', 'unspecified']).default('unspecified'),
  experienceLevel: z.enum(['fresher', 'entry-level', 'mid', 'senior', 'unspecified']).default('unspecified'),
  minExperienceYears: z.number().nullable().default(null),
  maxExperienceYears: z.number().nullable().default(null),
  graduationYears: z.array(z.number()).default([]),
  educationRequirements: z.array(z.string()).default([]),
  summary: z.string().default('')
});

export function analyzeJobDescriptionDeterministic({ title = '', location = '', description = '' }) {
  const combined = `${title}\n${location}\n${description}`;
  const allSkills = extractSkillsFromText(combined);

  // Split required vs preferred heuristically by section context
  const preferredSectionMatch = description.match(/(?:nice to have|preferred|good to have|bonus|plus)[\s\S]{0,800}/i);
  const preferredSectionText = preferredSectionMatch ? preferredSectionMatch[0] : '';
  const preferredSkills = preferredSectionText
    ? allSkills.filter((skill) => includesPhrase(preferredSectionText, skill) && !includesPhrase(description.replace(preferredSectionText, ''), skill))
    : [];
  const requiredSkills = allSkills.filter((skill) => !preferredSkills.includes(skill));

  // Work mode
  let workMode = 'unspecified';
  if (/\bremote\b|\bwork from home\b|\bwfh\b/i.test(combined)) workMode = 'remote';
  else if (/\bhybrid\b/i.test(combined)) workMode = 'hybrid';
  else if (/\bon[- ]?site\b|\bin[- ]?office\b/i.test(combined)) workMode = 'onsite';

  // Employment type
  let employmentType = 'full-time';
  if (/\bintern(?:ship)?\b/i.test(combined)) employmentType = 'internship';
  else if (/\bpart[- ]?time\b/i.test(combined)) employmentType = 'part-time';
  else if (/\bcontract(?:or)?\b|\bfreelance\b/i.test(combined)) employmentType = 'contract';
  else if (!/\bfull[- ]?time\b|\bpermanent\b|\bgraduate\b|\bengineer\b|\bdeveloper\b|\banalyst\b/i.test(combined)) {
    employmentType = 'unspecified';
  }

  // Experience years detection
  const expMatches = [...description.matchAll(/(\d+(?:\.\d+)?)\s*(?:-|to)?\s*(\d+(?:\.\d+)?)?\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:relevant\s+)?experience/gi)];
  let minExperienceYears = null;
  let maxExperienceYears = null;
  for (const m of expMatches) {
    const low = Number(m[1]);
    const high = m[2] ? Number(m[2]) : low;
    minExperienceYears = minExperienceYears === null ? low : Math.min(minExperienceYears, low);
    maxExperienceYears = maxExperienceYears === null ? high : Math.max(maxExperienceYears, high);
  }

  const fresherSignals = /\b(fresher|entry[- ]level|new grad|graduate trainee|campus|0-1\s*years?|intern(?:ship)?)\b/i.test(combined);
  let experienceLevel = 'unspecified';
  if (/\b(fresher|new grad|graduate trainee|intern(?:ship)?)\b/i.test(combined) || (maxExperienceYears !== null && maxExperienceYears <= 1)) {
    experienceLevel = 'fresher';
  } else if (/\bentry[- ]level\b|\bjunior\b/i.test(combined) || (maxExperienceYears !== null && maxExperienceYears <= 2)) {
    experienceLevel = 'entry-level';
  } else if (/\bsenior\b|\blead\b|\bprincipal\b|\bstaff\b/i.test(title) || (minExperienceYears !== null && minExperienceYears >= 5)) {
    experienceLevel = 'senior';
  } else if (minExperienceYears !== null && minExperienceYears >= 2) {
    experienceLevel = 'mid';
  } else if (fresherSignals) {
    experienceLevel = 'fresher';
  }

  // Graduation years
  const gradMatches = description.match(/(?:graduat\w*|class of|batch of|passing out|expected to graduate)[^.!?\n]{0,80}/gi) || [];
  const gradYearsSet = new Set();
  for (const fragment of gradMatches) {
    const years = fragment.match(/\b(202[0-9]|203[0-5])\b/g) || [];
    for (const y of years) gradYearsSet.add(Number(y));
  }

  // Salary parsing (lightweight)
  const salaryMatch = description.match(/(?:₹|INR|USD|\$|EUR|€)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:LPA|k|K|M|per annum|\/yr|\/month|a month|a year))?(?:\s*(?:-|to)\s*(?:₹|INR|USD|\$|EUR|€)?\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:LPA|k|K|M))?)?/i);

  return {
    requiredSkills,
    preferredSkills,
    workMode,
    employmentType,
    experienceLevel,
    minExperienceYears,
    maxExperienceYears,
    graduationYears: [...gradYearsSet],
    salaryText: salaryMatch ? salaryMatch[0].trim() : '',
    fresherSignals,
    normalizedTitle: normalizeText(title)
  };
}

export async function analyzeJobDescription({ userId = null, title = '', company = '', location = '', description = '', useAI = false }) {
  const deterministic = analyzeJobDescriptionDeterministic({ title, location, description });
  const aiStatus = getAIConfigurationStatus();
  if (!useAI || !aiStatus.anyConfigured) {
    return { ...deterministic, aiEnriched: false };
  }

  const prompt = `Extract structured requirements from this job posting.
Title: ${title}
Company: ${company}
Location: ${location}
${wrapUntrustedInput('job_description', description, 12000)}

Return JSON with keys: requiredSkills (string[]), preferredSkills (string[]), workMode ("remote"|"hybrid"|"onsite"|"unspecified"), employmentType ("full-time"|"internship"|"part-time"|"contract"|"unspecified"), experienceLevel ("fresher"|"entry-level"|"mid"|"senior"|"unspecified"), minExperienceYears (number|null), maxExperienceYears (number|null), graduationYears (number[]), educationRequirements (string[]), summary (string).`;

  const res = await generateStructuredJSON({
    userId,
    serviceName: 'job_description_analyzer',
    promptVersion: 'v1',
    systemPrompt: 'You are a precise recruitment job-description parser.',
    userPrompt: prompt,
    schema: aiAnalysisSchema,
    temperature: 0.1
  });

  return {
    ...deterministic,
    requiredSkills: [...new Set([...deterministic.requiredSkills, ...res.data.requiredSkills])],
    preferredSkills: [...new Set([...deterministic.preferredSkills, ...res.data.preferredSkills])],
    workMode: res.data.workMode !== 'unspecified' ? res.data.workMode : deterministic.workMode,
    employmentType: res.data.employmentType !== 'unspecified' ? res.data.employmentType : deterministic.employmentType,
    experienceLevel: res.data.experienceLevel !== 'unspecified' ? res.data.experienceLevel : deterministic.experienceLevel,
    minExperienceYears: res.data.minExperienceYears ?? deterministic.minExperienceYears,
    maxExperienceYears: res.data.maxExperienceYears ?? deterministic.maxExperienceYears,
    graduationYears: res.data.graduationYears.length ? res.data.graduationYears : deterministic.graduationYears,
    educationRequirements: res.data.educationRequirements,
    aiSummary: res.data.summary,
    aiEnriched: true
  };
}
