import { z } from 'zod';
import { DEFAULT_MATCH_WEIGHTS } from '../../models/index.js';
import {
  extractSkillsFromText,
  findTransferableSkills,
  getCuratedResourcesForSkill,
  includesPhrase,
  normalizeText,
  splitList
} from '../../utils/skills.js';
import { analyzeJobDescriptionDeterministic } from './jobDescriptionAnalyzer.js';
import { generateStructuredJSON, getAIConfigurationStatus, wrapUntrustedInput } from './aiProvider.js';

const semanticMatchSchema = z.object({
  semanticScore: z.number().min(0).max(100),
  alignmentSummary: z.string(),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  improvementSuggestions: z.array(z.string()).default([])
});

const DEGREE_ALIASES = {
  btech: ['b.tech', 'btech', 'b.e', 'be', 'bachelor of technology', 'bachelor of engineering', 'engineering'],
  bsc: ['b.sc', 'bsc', 'bachelor of science'],
  bca: ['bca', 'bachelor of computer applications'],
  mca: ['mca', 'master of computer applications'],
  mtech: ['m.tech', 'mtech', 'master of technology', 'm.e', 'master of engineering'],
  bachelor: ['bachelor', 'undergraduate', 'graduate', 'degree'],
  master: ['master', 'postgraduate', 'ms', 'm.sc']
};

function checkEducationEligibility(profile, description) {
  const degree = String(profile.degree || '').trim();
  const branch = String(profile.branch || '').trim();
  const descLower = description.toLowerCase();

  const mentionsDegreeConstraint = /\b(b\.?tech|b\.?e|m\.?tech|bca|mca|b\.?sc|m\.?sc|bachelor|master|phd|diploma|degree\s+in|computer science|information technology|ece|eee)\b/i.test(description);
  if (!degree && !branch) {
    return {
      status: mentionsDegreeConstraint ? 'insufficient_info' : 'not_specified',
      eligible: null,
      score: mentionsDegreeConstraint ? null : 70,
      reason: mentionsDegreeConstraint ? 'Add your degree and branch in your profile to verify education eligibility.' : 'No specific degree constraint detected.'
    };
  }
  if (!mentionsDegreeConstraint) {
    return {
      status: 'not_specified',
      eligible: true,
      score: 85,
      reason: 'Job description does not restrict specific degrees; your education profile is compatible.'
    };
  }

  let degreeMatch = false;
  if (degree) {
    if (includesPhrase(description, degree)) degreeMatch = true;
    for (const [, aliases] of Object.entries(DEGREE_ALIASES)) {
      const candidateHas = aliases.some((a) => includesPhrase(degree, a));
      const jdHas = aliases.some((a) => descLower.includes(a));
      if (candidateHas && jdHas) degreeMatch = true;
    }
    if (/\bbachelor|graduate|undergraduate|any degree\b/i.test(description) && /\bb\.?tech|b\.?e|b\.?sc|bca|bachelor/i.test(degree)) {
      degreeMatch = true;
    }
  }
  const branchMatch = branch ? includesPhrase(description, branch) || (/\b(computer science|cs|it|software)\b/i.test(branch) && /\b(computer science|cs|it|software|related field)\b/i.test(description)) : false;

  if (degreeMatch || branchMatch) {
    return {
      status: 'eligible',
      eligible: true,
      score: 100,
      reason: `Your education (${[degree, branch].filter(Boolean).join(' - ')}) matches the job requirements.`
    };
  }

  return {
    status: 'not_eligible',
    eligible: false,
    score: 20,
    reason: `The job specifies education requirements that may not align with ${[degree, branch].filter(Boolean).join(' / ')}.`
  };
}

function checkGraduationYear(profile, parsedJob) {
  const gradYear = Number(profile.graduationYear);
  const requiredYears = parsedJob.graduationYears || [];
  if (requiredYears.length === 0) {
    return { status: 'not_specified', eligible: true, score: 85, reason: 'No graduation year restriction specified.' };
  }
  if (!gradYear) {
    return {
      status: 'insufficient_info',
      eligible: null,
      score: null,
      reason: `Listing mentions graduation year(s) ${requiredYears.join(', ')}; add your graduation year to verify.`
    };
  }
  if (requiredYears.includes(gradYear)) {
    return {
      status: 'eligible',
      eligible: true,
      score: 100,
      reason: `Your graduation year (${gradYear}) matches the target batch (${requiredYears.join(', ')}).`
    };
  }
  return {
    status: 'not_eligible',
    eligible: false,
    score: 10,
    reason: `The listing specifies graduation year ${requiredYears.join(', ')}, which does not include ${gradYear}.`
  };
}

function checkExperienceEligibility(profile, parsedJob) {
  const candidateYears = Number(profile.yearsOfExperience || 0);
  const candidateType = profile.candidateType || 'fresher';
  const minReq = parsedJob.minExperienceYears;
  const maxReq = parsedJob.maxExperienceYears;
  const fresherAllowed = parsedJob.experienceLevel === 'fresher' || parsedJob.experienceLevel === 'entry-level' || parsedJob.fresherSignals;

  if (minReq === null && !fresherAllowed) {
    return {
      status: 'unclear',
      eligible: null,
      score: 65,
      label: 'Experience requirements unclear',
      reason: 'Experience requirement is not explicitly stated; verify on the original listing.'
    };
  }

  if (fresherAllowed && (minReq === null || minReq <= 1)) {
    return {
      status: 'eligible',
      eligible: true,
      score: 100,
      label: 'Fresher / entry-level friendly',
      reason: 'Role explicitly welcomes freshers, graduates, interns, or <=1 year experience.'
    };
  }

  if (minReq !== null) {
    if (candidateYears >= minReq) {
      return {
        status: 'eligible',
        eligible: true,
        score: 100,
        label: `${minReq}+ yr(s) required (met)`,
        reason: `Your experience (${candidateYears} yrs) meets the ${minReq}+ yr requirement.`
      };
    }
    if (candidateYears + 1 >= minReq && minReq <= 2) {
      return {
        status: 'potentially_eligible',
        eligible: true,
        score: 60,
        label: `${minReq}${maxReq && maxReq > minReq ? `-${maxReq}` : '+'} yr(s) requested`,
        reason: `Requests ${minReq}+ year(s) of experience; borderline for a ${candidateType}—strong projects may help.`
      };
    }
    return {
      status: 'not_eligible',
      eligible: false,
      score: 15,
      label: `${minReq}+ yr(s) required`,
      reason: `Requires ${minReq}+ years of experience, whereas your profile lists ${candidateYears} year(s).`
    };
  }

  return {
    status: 'eligible',
    eligible: true,
    score: 85,
    label: 'Compatible',
    reason: 'Experience expectations appear compatible.'
  };
}

function checkLocationCompatibility(profile, jobLocation, description, workMode) {
  const prefLocations = splitList(profile.preferredLocations);
  if (workMode === 'remote' || /\bremote\b/i.test(jobLocation)) {
    return { status: 'compatible', compatible: true, score: 100, reason: 'Remote role is compatible with your location preferences.' };
  }
  if (prefLocations.length === 0) {
    return { status: 'not_specified', compatible: null, score: null, reason: 'Set preferred locations in your profile to score location fit.' };
  }
  const combined = `${jobLocation} ${description}`;
  const matched = prefLocations.find((loc) => includesPhrase(combined, loc));
  if (matched) {
    return { status: 'compatible', compatible: true, score: 100, reason: `Matches your preferred location (${matched}).` };
  }
  if (profile.openToRelocation) {
    return { status: 'relocation', compatible: true, score: 65, reason: `Location (${jobLocation}) differs from preferences, though you indicated openness to relocation.` };
  }
  return { status: 'mismatch', compatible: false, score: 25, reason: `Location (${jobLocation}) does not match your preferred locations.` };
}

function checkProjectRelevance(profile, requiredSkills, preferredSkills, jobText) {
  const projectsText = [
    profile.projects || '',
    ...(profile.structuredProjects || []).map((p) => `${p.title} ${p.description} ${(p.technologies || []).join(' ')}`)
  ].join(' ').trim();

  if (!projectsText) {
    return { score: null, matchedSkills: [], reason: 'Add projects to your profile to evaluate project relevance.' };
  }
  const targetSkills = [...requiredSkills, ...preferredSkills];
  const projectMatchedSkills = targetSkills.filter((skill) => includesPhrase(projectsText, skill));
  const projectTokens = normalizeText(projectsText).split(' ').filter((w) => w.length > 3);
  const tokenOverlap = projectTokens.filter((tok) => includesPhrase(jobText, tok));

  const skillRatio = targetSkills.length ? projectMatchedSkills.length / targetSkills.length : 0;
  const overlapBonus = Math.min(35, tokenOverlap.length * 7);
  const score = Math.min(100, Math.round(skillRatio * 75 + overlapBonus + 15));

  return {
    score,
    matchedSkills: projectMatchedSkills,
    reason: projectMatchedSkills.length
      ? `Your projects demonstrate relevant skills: ${projectMatchedSkills.join(', ')}.`
      : 'Your projects have partial domain alignment; highlight relevant technical outcomes.'
  };
}

export async function evaluateJobMatch({
  userId = null,
  job,
  profile = {},
  resumeText = '',
  weights = DEFAULT_MATCH_WEIGHTS,
  useSemanticAI = false
}) {
  const parsed = analyzeJobDescriptionDeterministic({
    title: job.title,
    location: job.location,
    description: job.description
  });

  const requiredSkills = [...new Set([...(job.requiredSkills || []), ...parsed.requiredSkills])];
  const preferredSkills = [...new Set([...(job.preferredSkills || []), ...parsed.preferredSkills])];

  const resumeDetectedSkills = extractSkillsFromText(resumeText);
  const candidateSkillsRaw = [
    ...splitList(profile.technicalSkills),
    ...splitList(profile.programmingLanguages),
    ...resumeDetectedSkills
  ];
  const candidateSkills = [...new Set(candidateSkillsRaw)];

  const matchedSkills = requiredSkills.filter((reqSkill) =>
    candidateSkills.some((cs) => normalizeText(cs) === normalizeText(reqSkill) || includesPhrase(cs, reqSkill))
  );
  const missingSkills = requiredSkills.filter((reqSkill) => !matchedSkills.includes(reqSkill));
  const transferableSkills = [];
  for (const miss of missingSkills) {
    const related = findTransferableSkills(miss, candidateSkills);
    if (related.length) {
      transferableSkills.push(`${miss} (transferable from ${related.join(', ')})`);
    }
  }

  // Dimension 1: Technical skills (0-100)
  let technicalSkillsScore = null;
  if (requiredSkills.length > 0) {
    const prefMatched = preferredSkills.filter((ps) =>
      candidateSkills.some((cs) => normalizeText(cs) === normalizeText(ps))
    ).length;
    const base = (matchedSkills.length / requiredSkills.length) * 85;
    const transferBonus = Math.min(10, transferableSkills.length * 4);
    const prefBonus = preferredSkills.length ? (prefMatched / preferredSkills.length) * 15 : 15;
    technicalSkillsScore = Math.min(100, Math.round(base + transferBonus + (matchedSkills.length ? prefBonus * 0.5 : 0)));
  } else if (candidateSkills.length > 0) {
    const anyHit = candidateSkills.some((s) => includesPhrase(`${job.title} ${job.description}`, s));
    technicalSkillsScore = anyHit ? 75 : 45;
  }

  // Dimension 2: Education
  const educationCheck = checkEducationEligibility(profile, job.description);
  // Dimension 3: Experience
  const experienceCheck = checkExperienceEligibility(profile, parsed);
  // Dimension 4: Projects
  const projectRelevance = checkProjectRelevance(profile, requiredSkills, preferredSkills, `${job.title} ${job.description}`);
  // Dimension 5: Job role relevance
  const preferredRoles = splitList(profile.preferredRoles);
  let roleScore = null;
  if (preferredRoles.length > 0) {
    const roleHit = preferredRoles.some((r) => includesPhrase(`${job.title} ${job.description}`, r));
    roleScore = roleHit ? 100 : 35;
  }
  // Dimension 6: Location
  const locationCheck = checkLocationCompatibility(profile, job.location || '', job.description, parsed.workMode);
  // Dimension 7: Graduation year
  const graduationYearCheck = checkGraduationYear(profile, parsed);
  // Dimension 8: Resume relevance
  let resumeRelevanceScore = null;
  let semanticAnalysis = null;
  if (resumeText && resumeText.trim().length > 40) {
    const jdKeywords = [...new Set(normalizeText(`${job.title} ${job.description}`).split(' ').filter((w) => w.length > 4))].slice(0, 60);
    const resumeNorm = normalizeText(resumeText);
    const overlapCount = jdKeywords.filter((kw) => resumeNorm.includes(kw)).length;
    resumeRelevanceScore = jdKeywords.length ? Math.min(100, Math.round((overlapCount / Math.min(25, jdKeywords.length)) * 100)) : 50;
  }

  if (useSemanticAI && getAIConfigurationStatus().anyConfigured) {
    try {
      const aiRes = await generateStructuredJSON({
        userId,
        serviceName: 'job_matching_semantic',
        promptVersion: 'v1',
        systemPrompt: 'You evaluate candidate-job semantic alignment objectively without inventing facts.',
        userPrompt: `Compare candidate profile & resume against job description.
Candidate: ${JSON.stringify({
  degree: profile.degree,
  branch: profile.branch,
  graduationYear: profile.graduationYear,
  yearsOfExperience: profile.yearsOfExperience || 0,
  skills: candidateSkills,
  projects: profile.projects
})}
${wrapUntrustedInput('resume_excerpt', resumeText, 4000)}
Job: ${job.title} at ${job.company} (${job.location})
${wrapUntrustedInput('job_description', job.description, 6000)}
Return JSON: { semanticScore (0-100), alignmentSummary (string), strengths (string[]), weaknesses (string[]), improvementSuggestions (string[]) }.`,
        schema: semanticMatchSchema,
        temperature: 0.2
      });
      semanticAnalysis = aiRes.data;
      resumeRelevanceScore = semanticAnalysis.semanticScore;
    } catch {
      // Non-fatal fallback to deterministic resume relevance
    }
  }

  // Normalized weighted scoring across available dimensions
  const activeWeights = { ...DEFAULT_MATCH_WEIGHTS, ...(weights || {}) };
  const dimensions = [
    { key: 'technicalSkills', label: 'Technical Skills', weight: activeWeights.technicalSkills, score: technicalSkillsScore },
    { key: 'education', label: 'Education', weight: activeWeights.education, score: educationCheck.score },
    { key: 'experience', label: 'Experience', weight: activeWeights.experience, score: experienceCheck.score },
    { key: 'projects', label: 'Projects', weight: activeWeights.projects, score: projectRelevance.score },
    { key: 'jobRoleRelevance', label: 'Role Relevance', weight: activeWeights.jobRoleRelevance, score: roleScore },
    { key: 'location', label: 'Location', weight: activeWeights.location, score: locationCheck.score },
    { key: 'graduationYear', label: 'Graduation Year', weight: activeWeights.graduationYear, score: graduationYearCheck.score },
    { key: 'resumeRelevance', label: 'Resume Relevance', weight: activeWeights.resumeRelevance, score: resumeRelevanceScore }
  ];

  const available = dimensions.filter((d) => d.score !== null && d.weight > 0);
  const totalAvailableWeight = available.reduce((acc, d) => acc + d.weight, 0);

  const breakdown = {};
  let overallScore = 0;
  for (const d of dimensions) {
    const normalizedWeight = d.score !== null && totalAvailableWeight > 0
      ? Number(((d.weight / totalAvailableWeight) * 100).toFixed(1))
      : 0;
    const weightedContribution = d.score !== null ? Number(((d.score * normalizedWeight) / 100).toFixed(1)) : 0;
    overallScore += weightedContribution;
    breakdown[d.key] = {
      label: d.label,
      configuredWeight: d.weight,
      normalizedWeight,
      score: d.score,
      available: d.score !== null,
      weightedContribution
    };
  }
  overallScore = Math.max(0, Math.min(100, Math.round(overallScore)));

  // Mandatory Eligibility Status (NEVER hidden by a high score!)
  const hardFail =
    experienceCheck.eligible === false ||
    educationCheck.eligible === false ||
    graduationYearCheck.eligible === false;

  const missingInfo =
    !profile.degree && !profile.technicalSkills && !resumeText;

  let eligibilityStatus = 'Eligible';
  if (missingInfo) {
    eligibilityStatus = 'Insufficient Information';
  } else if (hardFail) {
    eligibilityStatus = 'Not Eligible';
  } else if (
    experienceCheck.status === 'unclear' ||
    experienceCheck.status === 'potentially_eligible' ||
    educationCheck.eligible === null ||
    graduationYearCheck.eligible === null ||
    missingSkills.length > Math.ceil(requiredSkills.length / 2)
  ) {
    eligibilityStatus = 'Potentially Eligible';
  }

  // Strengths, Weaknesses, Suggestions, Curated Learning Resources
  const strengths = semanticAnalysis?.strengths?.length ? semanticAnalysis.strengths : [];
  if (!strengths.length) {
    if (matchedSkills.length) strengths.push(`Matches ${matchedSkills.length} required skill(s): ${matchedSkills.join(', ')}.`);
    if (experienceCheck.eligible === true) strengths.push(experienceCheck.reason);
    if (educationCheck.eligible === true) strengths.push(educationCheck.reason);
    if (projectRelevance.matchedSkills.length) strengths.push(projectRelevance.reason);
  }

  const weaknesses = semanticAnalysis?.weaknesses?.length ? semanticAnalysis.weaknesses : [];
  if (!weaknesses.length) {
    if (missingSkills.length) weaknesses.push(`Missing listed skills: ${missingSkills.join(', ')}.`);
    if (experienceCheck.eligible === false) weaknesses.push(experienceCheck.reason);
    if (educationCheck.eligible === false) weaknesses.push(educationCheck.reason);
    if (graduationYearCheck.eligible === false) weaknesses.push(graduationYearCheck.reason);
  }

  const improvementSuggestions = semanticAnalysis?.improvementSuggestions?.length ? semanticAnalysis.improvementSuggestions : [];
  if (!improvementSuggestions.length) {
    if (missingSkills.length) improvementSuggestions.push(`Build hands-on familiarity and a small project using ${missingSkills.slice(0, 3).join(', ')}.`);
    if (!resumeText) improvementSuggestions.push('Upload your PDF or DOCX resume to unlock full keyword and ATS matching.');
    if (transferableSkills.length) improvementSuggestions.push(`Highlight transferable skills in your resume: ${transferableSkills.join('; ')}.`);
  }

  const recommendedResources = missingSkills
    .map((skill) => ({ skill, resources: getCuratedResourcesForSkill(skill) }))
    .filter((entry) => entry.resources.length > 0);

  const reasons = [
    ...strengths,
    ...weaknesses
  ];

  const skillMatchPercentage = requiredSkills.length
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : (technicalSkillsScore ?? 0);

  return {
    overallScore,
    score: overallScore, // backward compatibility
    skillMatchPercentage,
    eligibilityStatus,
    weightsUsed: activeWeights,
    breakdown,
    requiredSkills,
    preferredSkills,
    matchedSkills,
    missingSkills,
    transferableSkills,
    educationCheck,
    degreeCheck: educationCheck,
    graduationYearCheck,
    experienceCheck,
    locationCheck,
    projectRelevance,
    semanticAnalysis,
    strengths,
    weaknesses,
    improvementSuggestions,
    recommendedResources,
    // Legacy compatibility keys used by existing JobModal/Tracker
    experienceRequired: experienceCheck.label,
    educationEligible: educationCheck.eligible !== false,
    graduationYearEligible: graduationYearCheck.eligible !== false,
    experienceCompatible: experienceCheck.eligible !== false,
    locationCompatible: locationCheck.compatible,
    salaryDisclosure: job.salaryText || parsed.salaryText || 'Pay not disclosed',
    unclearRequirements: eligibilityStatus === 'Potentially Eligible' || eligibilityStatus === 'Insufficient Information',
    reasons
  };
}
