import { describe, expect, it } from 'vitest';
import { evaluateJobMatch } from '../src/services/ai/jobMatchingService.js';
import { runJavaScriptCodingTests } from '../src/services/ai/interviewService.js';
import { analyzeATS, parseResumeTextDeterministic } from '../src/services/ai/resumeIntelligenceService.js';

describe('Core Deterministic Intelligence Services', () => {
  it('normalizes matching weights when profile fields are missing and surfaces Not Eligible separately', async () => {
    const result = await evaluateJobMatch({
      job: {
        title: 'Senior Python Engineer',
        company: 'DataCo',
        location: 'Hyderabad',
        description: 'Requires 4+ years of experience in Python, SQL, and Docker. Class of 2022 preferred.'
      },
      profile: {
        degree: 'B.Tech',
        branch: 'Computer Science',
        graduationYear: '2026',
        yearsOfExperience: 0,
        technicalSkills: 'Python, SQL, Docker'
      }
    });

    expect(result.matchedSkills).toEqual(expect.arrayContaining(['Python', 'SQL', 'Docker']));
    expect(result.eligibilityStatus).toBe('Not Eligible');
    expect(result.experienceCheck.eligible).toBe(false);
    expect(result.graduationYearCheck.eligible).toBe(false);
  });

  it('executes coding test cases in a restricted VM sandbox safely', () => {
    const res = runJavaScriptCodingTests(
      'function add(a, b) { return a + b; }',
      'add',
      [{ input: [2, 3], expected: 5 }, { input: [-1, 4], expected: 3 }]
    );
    expect(res.ran).toBe(true);
    expect(res.passed).toBe(2);
    expect(res.total).toBe(2);
  });

  it('parses resume text and flags missing sections & keywords in ATS analysis', () => {
    const raw = `
      Aanya Sharma
      aanya@example.com | +91 9876543210
      Skills
      JavaScript, React, SQL
      Projects
      - Built an accessible React dashboard with unit tests
    `;
    const parsed = parseResumeTextDeterministic(raw);
    expect(parsed.contact.email).toBe('aanya@example.com');
    expect(parsed.skills).toContain('React');

    const ats = analyzeATS({
      rawText: raw,
      parsedData: parsed,
      job: { title: 'Full Stack Engineer', location: 'Remote', description: 'Needs React, Node.js, SQL, Kubernetes.' }
    });
    expect(ats.disclaimer).toContain('not an external ATS vendor score');
    expect(ats.matchedKeywords).toEqual(expect.arrayContaining(['React', 'SQL']));
    expect(ats.missingKeywords).toEqual(expect.arrayContaining(['Node.js', 'Kubernetes']));
  });
});
