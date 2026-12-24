import { z } from 'zod';
import { splitList } from '../../utils/skills.js';
import { generateStructuredJSON, wrapUntrustedInput } from './aiProvider.js';

const fullPreparationSchema = z.object({
  coverLetter: z.string(),
  recruiterMessage: z.string(),
  connectionRequest: z.string(),
  hrEmail: z.string(),
  referralRequest: z.string(),
  applicationAnswers: z.array(z.object({
    question: z.string(),
    answer: z.string()
  })).default([]),
  tailoredTexts: z.object({
    whyHireMe: z.string(),
    tellMeAboutYourself: z.string(),
    careerObjective: z.string(),
    professionalSummary: z.string(),
    expectedSalaryResponse: z.string(),
    projectExplanation: z.string()
  }),
  resumeImprovements: z.array(z.string()).default([])
});

export async function generateApplicationMaterials({
  userId,
  profile,
  resumeText = '',
  job,
  tone = 'Professional',
  companyInfo = '',
  customQuestions = []
}) {
  const facts = {
    fullName: profile.fullName,
    candidateType: profile.candidateType || 'fresher',
    education: [profile.degree, profile.branch, profile.college, profile.graduationYear, profile.score].filter(Boolean),
    skills: [...new Set([...splitList(profile.technicalSkills), ...splitList(profile.programmingLanguages)])],
    projects: profile.structuredProjects?.length ? profile.structuredProjects : splitList(profile.projects),
    workHistory: profile.workHistory || [],
    certifications: profile.certifications || [],
    expectedSalary: profile.expectedSalary || '',
    resumeExcerpt: (resumeText || '').slice(0, 6000)
  };

  const questionsInstruction = customQuestions.length
    ? `Include answers for these specific questions: ${JSON.stringify(customQuestions)}.`
    : 'Include 3 standard fresher screening questions (e.g., notice period/availability, relocation/work mode, relevant project).';

  const prompt = `Prepare truthful, personalized application materials in a "${tone}" tone.
Candidate facts (the ONLY permitted source of candidate claims; never invent skills, jobs, certifications, or metrics):
${JSON.stringify(facts)}

Target Job:
Title: ${job.title}
Company: ${job.company}
Location: ${job.location}
Verified company context (if supplied): ${companyInfo || 'None provided'}
${wrapUntrustedInput('job_description', job.description, 9000)}

${questionsInstruction}

Return JSON with EXACT keys:
- coverLetter (string)
- recruiterMessage (string, LinkedIn DM style)
- connectionRequest (string, <= 280 characters)
- hrEmail (string with Subject line)
- referralRequest (string)
- applicationAnswers (array of { question, answer })
- tailoredTexts: { whyHireMe, tellMeAboutYourself, careerObjective, professionalSummary, expectedSalaryResponse, projectExplanation }
- resumeImprovements (array of actionable suggestions without fabricating facts)

If expectedSalary is empty, expectedSalaryResponse must guide the candidate to state openness to market standards or fill in their figure rather than inventing a salary number.`;

  const result = await generateStructuredJSON({
    userId,
    serviceName: 'application_assistant',
    promptVersion: 'v2',
    systemPrompt: `You are an ethical career writing assistant. Tone: ${tone}. Only state candidate facts explicitly present in candidateFacts.`,
    userPrompt: prompt,
    schema: fullPreparationSchema,
    temperature: 0.3
  });

  return {
    materials: result.data,
    meta: result.meta
  };
}
