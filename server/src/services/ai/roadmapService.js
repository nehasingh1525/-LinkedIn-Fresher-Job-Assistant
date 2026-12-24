import { z } from 'zod';
import {
  extractSkillsFromText,
  getCuratedResourcesForSkill,
  normalizeText,
  splitList
} from '../../utils/skills.js';
import { generateStructuredJSON, getAIConfigurationStatus, wrapUntrustedInput } from './aiProvider.js';
import { analyzeJobDescriptionDeterministic } from './jobDescriptionAnalyzer.js';

const aiRoadmapSchema = z.object({
  milestones: z.array(z.object({
    weekNumber: z.number().int().min(1),
    title: z.string(),
    skillName: z.string(),
    priority: z.enum(['critical', 'high', 'medium']),
    dailyTasks: z.array(z.object({
      title: z.string(),
      estimatedMinutes: z.number().int().min(10).max(240)
    })),
    practiceQuestions: z.array(z.string()),
    projectRecommendation: z.string(),
    revisionPlan: z.string()
  })).min(1)
});

export function analyzeSkillGap({ profile = {}, resumeText = '', targetRole = '', job = null }) {
  const candidateSkills = [...new Set([
    ...splitList(profile.technicalSkills),
    ...splitList(profile.programmingLanguages),
    ...extractSkillsFromText(resumeText)
  ])];

  let targetSkills = [];
  if (job?.description) {
    const parsed = analyzeJobDescriptionDeterministic({ title: job.title, location: job.location, description: job.description });
    targetSkills = [...new Set([...(job.requiredSkills || []), ...parsed.requiredSkills, ...(job.preferredSkills || []), ...parsed.preferredSkills])];
  } else {
    // Role-based baseline expectations when no specific job is attached
    const roleLower = (targetRole || '').toLowerCase();
    if (roleLower.includes('frontend') || roleLower.includes('react')) {
      targetSkills = ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Git', 'Testing'];
    } else if (roleLower.includes('data') || roleLower.includes('analyst')) {
      targetSkills = ['SQL', 'Python', 'Excel', 'Data Analysis', 'Power BI', 'Tableau'];
    } else if (roleLower.includes('backend') || roleLower.includes('node')) {
      targetSkills = ['JavaScript', 'Node.js', 'Express', 'SQL', 'MongoDB', 'REST API', 'Docker', 'Git'];
    } else {
      targetSkills = ['Data Structures & Algorithms', 'SQL', 'JavaScript', 'Python', 'Git', 'REST API', 'DBMS'];
    }
  }

  const normCandidate = new Set(candidateSkills.map(normalizeText));
  const existingSkills = targetSkills.filter((s) => normCandidate.has(normalizeText(s)));
  const missingSkills = targetSkills.filter((s) => !normCandidate.has(normalizeText(s)));
  const weakSkills = candidateSkills.filter((cs) => {
    const projectText = normalizeText(profile.projects || '');
    return targetSkills.some((ts) => normalizeText(ts) === normalizeText(cs)) && !projectText.includes(normalizeText(cs));
  });

  const highPrioritySkills = missingSkills.slice(0, 4);

  return {
    existingSkills,
    missingSkills,
    weakSkills,
    highPrioritySkills,
    targetSkills
  };
}

function buildDeterministicMilestones({ gap, dailyGoalMinutes, totalWeeks }) {
  const focusSkills = [...gap.highPrioritySkills, ...gap.missingSkills.slice(4), ...gap.weakSkills].filter((v, i, a) => a.indexOf(v) === i);
  const effectiveSkills = focusSkills.length ? focusSkills : ['Data Structures & Algorithms', 'System Design', 'Testing'];

  const milestones = [];
  for (let w = 1; w <= totalWeeks; w += 1) {
    const skillName = effectiveSkills[(w - 1) % effectiveSkills.length];
    const isCritical = gap.highPrioritySkills.includes(skillName);
    const resources = getCuratedResourcesForSkill(skillName).map((r) => ({ ...r, verified: true }));

    milestones.push({
      weekNumber: w,
      title: `Week ${w}: Build Practical Mastery in ${skillName}`,
      skillName,
      priority: isCritical ? 'critical' : 'high',
      dailyTasks: [
        { title: `Read core ${skillName} documentation and fundamentals`, estimatedMinutes: Math.min(90, dailyGoalMinutes) },
        { title: `Complete 3 guided exercises applying ${skillName}`, estimatedMinutes: Math.min(90, dailyGoalMinutes) },
        { title: `Build a small feature or module using ${skillName}`, estimatedMinutes: Math.min(120, dailyGoalMinutes) },
        { title: `Review notes, write tests, and summarize key concepts`, estimatedMinutes: Math.min(60, dailyGoalMinutes) }
      ],
      practiceQuestions: [
        `What core problem does ${skillName} solve and what are its main trade-offs?`,
        `Describe a bug or edge case you encountered while practicing ${skillName}.`
      ],
      projectRecommendation: `Create a focused mini-project or module demonstrating ${skillName} with clean documentation and tests.`,
      resources,
      revisionPlan: `End-of-week 30-minute active recall quiz and code review on ${skillName}.`
    });
  }
  return milestones;
}

export async function generatePersonalizedRoadmap({ userId, profile, resumeText = '', targetRole, job = null, dailyGoalMinutes = 60, totalWeeks = 4 }) {
  const gap = analyzeSkillGap({ profile, resumeText, targetRole, job });
  const useAI = getAIConfigurationStatus().anyConfigured;

  if (!useAI) {
    return {
      gap,
      milestones: buildDeterministicMilestones({ gap, dailyGoalMinutes, totalWeeks }),
      usedAI: false
    };
  }

  try {
    const prompt = `Create a ${totalWeeks}-week practical career learning roadmap (${dailyGoalMinutes} mins/day) for a ${profile.candidateType || 'fresher'} targeting "${targetRole}".
Skill gap analysis:
- Existing skills: ${JSON.stringify(gap.existingSkills)}
- Missing skills: ${JSON.stringify(gap.missingSkills)}
- Weak skills needing project proof: ${JSON.stringify(gap.weakSkills)}
${job ? wrapUntrustedInput('target_job', job.description, 4000) : ''}

Return JSON with key "milestones": array of ${totalWeeks} objects:
{ weekNumber, title, skillName, priority ("critical"|"high"|"medium"), dailyTasks: [{ title, estimatedMinutes }], practiceQuestions: [string], projectRecommendation: string, revisionPlan: string }.
Do NOT invent external URLs (resources are attached separately from a verified catalog).`;

    const res = await generateStructuredJSON({
      userId,
      serviceName: 'career_roadmap_generator',
      promptVersion: 'v1',
      systemPrompt: 'You are a technical mentor creating structured, realistic study plans without inventing URLs.',
      userPrompt: prompt,
      schema: aiRoadmapSchema,
      temperature: 0.3
    });

    // Attach ONLY verified curated documentation URLs
    const milestones = res.data.milestones.map((m) => ({
      ...m,
      resources: getCuratedResourcesForSkill(m.skillName).map((r) => ({ ...r, verified: true }))
    }));

    return { gap, milestones, usedAI: true };
  } catch {
    return {
      gap,
      milestones: buildDeterministicMilestones({ gap, dailyGoalMinutes, totalWeeks }),
      usedAI: false
    };
  }
}
