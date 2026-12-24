import vm from 'node:vm';
import { z } from 'zod';
import { extractSkillsFromText, splitList } from '../../utils/skills.js';
import { generateStructuredJSON, getAIConfigurationStatus, wrapUntrustedInput } from './aiProvider.js';

const questionsResponseSchema = z.object({
  questions: z.array(z.object({
    category: z.string(),
    questionText: z.string(),
    expectedTopics: z.array(z.string()).default([]),
    isCoding: z.boolean().default(false),
    functionName: z.string().default(''),
    starterCode: z.string().default(''),
    testCases: z.array(z.object({
      input: z.any(),
      expected: z.any()
    })).default([])
  })).min(1)
});

const evaluationSchema = z.object({
  technicalCorrectness: z.number().min(0).max(100),
  conceptualUnderstanding: z.number().min(0).max(100),
  communication: z.number().min(0).max(100),
  answerStructure: z.number().min(0).max(100),
  problemSolving: z.number().min(0).max(100),
  relevance: z.number().min(0).max(100),
  completeness: z.number().min(0).max(100),
  overallScore: z.number().min(0).max(100),
  feedback: z.string(),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  modelAnswerHint: z.string().default(''),
  followUpQuestionText: z.string().default('')
});

export function selectDynamicCategories({ job = null, interviewType = 'mixed', profile = {} }) {
  if (interviewType === 'hr') return ['HR', 'Behavioral', 'Project-based'];
  if (interviewType === 'behavioral') return ['Behavioral', 'Project-based', 'HR'];
  if (interviewType === 'dsa') return ['DSA', 'Technical', 'Problem Solving'];
  if (interviewType === 'system_design') return ['System Design', 'DBMS', 'Computer Networks'];
  if (interviewType === 'project') return ['Project-based', 'Technical', 'Behavioral'];

  const text = `${job?.title || ''} ${job?.description || ''} ${profile.technicalSkills || ''} ${profile.programmingLanguages || ''}`;
  const detected = extractSkillsFromText(text);
  const categories = new Set(['Technical', 'Project-based', 'HR']);

  if (detected.includes('JavaScript') || detected.includes('TypeScript')) categories.add('JavaScript');
  if (detected.includes('React')) categories.add('React');
  if (detected.includes('Node.js') || detected.includes('Express')) categories.add('Node.js');
  if (detected.includes('Python')) categories.add('Python');
  if (detected.includes('Java') || detected.includes('Spring Boot')) categories.add('Java');
  if (detected.includes('SQL') || detected.includes('PostgreSQL') || detected.includes('MySQL') || detected.includes('MongoDB')) categories.add('SQL & DBMS');
  if (/data structures|algorithms|dsa|software|developer|engineer/i.test(text)) categories.add('DSA');
  if (/operating system|linux|os|threads/i.test(text)) categories.add('Operating Systems');
  if (/network|http|tcp|dns|api/i.test(text)) categories.add('Computer Networks');
  if (/system design|scalability|architecture/i.test(text)) categories.add('System Design');
  if (interviewType === 'technical') categories.delete('HR');

  return [...categories].slice(0, 6);
}

function buildCuratedFallbackQuestions({ role, categories, difficulty, profile, count }) {
  const projectHint = splitList(profile.projects)[0] || 'your primary academic or personal project';
  const bank = {
    DSA: {
      category: 'DSA',
      questionText: 'Write a JavaScript function `twoSumIndices(nums, target)` that returns the zero-based indices `[i, j]` of two numbers adding up to `target`, or `[]` if none exist. Explain its time and space complexity.',
      expectedTopics: ['Hash map lookup', 'O(n) time complexity', 'Edge cases'],
      isCoding: true,
      functionName: 'twoSumIndices',
      starterCode: 'function twoSumIndices(nums, target) {\n  // Return [i, j] or []\n  return [];\n}',
      testCases: [
        { input: [[2, 7, 11, 15], 9], expected: [0, 1] },
        { input: [[3, 2, 4], 6], expected: [1, 2] },
        { input: [[1, 2, 3], 10], expected: [] }
      ]
    },
    JavaScript: {
      category: 'JavaScript',
      questionText: 'Explain how the JavaScript event loop schedules microtasks (Promises) versus macrotasks (setTimeout), and how closure scope works in asynchronous callbacks.',
      expectedTopics: ['Call stack', 'Microtask queue', 'Callback queue', 'Closures'],
      isCoding: false
    },
    React: {
      category: 'React',
      questionText: 'In React, when should you use `useEffect`, how do dependency arrays prevent stale closures or infinite loops, and why are stable `key` props important when rendering lists?',
      expectedTopics: ['Lifecycle synchronization', 'Dependency array', 'Reconciliation keys'],
      isCoding: false
    },
    'Node.js': {
      category: 'Node.js',
      questionText: 'How would you structure error handling, request validation, and authentication middleware in an Express.js REST API for a production service?',
      expectedTopics: ['Centralized error middleware', 'Input validation', 'HTTP status codes', 'JWT/Cookies'],
      isCoding: false
    },
    Python: {
      category: 'Python',
      questionText: 'Compare Python lists, tuples, and dictionaries in terms of mutability and lookup complexity, and explain how generators save memory.',
      expectedTopics: ['Mutability', 'Hash table O(1)', 'Lazy evaluation with yield'],
      isCoding: false
    },
    Java: {
      category: 'Java',
      questionText: 'Explain the contract between `equals()` and `hashCode()` in Java, and why breaking it causes bugs in `HashMap` or `HashSet`.',
      expectedTopics: ['Object equality', 'Hash buckets', 'Consistency contract'],
      isCoding: false
    },
    'SQL & DBMS': {
      category: 'SQL & DBMS',
      questionText: 'Explain ACID properties in relational databases and describe when an index speeds up a `SELECT` query versus when it adds write overhead.',
      expectedTopics: ['Atomicity/Consistency/Isolation/Durability', 'B-tree index', 'Read vs write tradeoff'],
      isCoding: false
    },
    'Operating Systems': {
      category: 'Operating Systems',
      questionText: 'What is the difference between a process and a thread, and how do deadlocks occur and get prevented?',
      expectedTopics: ['Address space', 'Context switching', 'Deadlock conditions'],
      isCoding: false
    },
    'Computer Networks': {
      category: 'Computer Networks',
      questionText: 'Walk through what happens at the network and application layers (DNS, TCP handshake, TLS, HTTP) when a client makes an HTTPS API request.',
      expectedTopics: ['DNS resolution', '3-way handshake', 'TLS', 'HTTP status/headers'],
      isCoding: false
    },
    'System Design': {
      category: 'System Design',
      questionText: `How would you design a scalable URL shortener or job-search notification service appropriate for a ${difficulty} candidate? Cover API endpoints, data model, and caching.`,
      expectedTopics: ['API design', 'Database schema', 'Indexing/Caching'],
      isCoding: false
    },
    'Project-based': {
      category: 'Project-based',
      questionText: `Tell me about ${projectHint}. What architecture choices did you make, what technical bottleneck did you hit, and how did you verify it worked?`,
      expectedTopics: ['Architecture trade-offs', 'Debugging process', 'Testing & verification'],
      isCoding: false
    },
    Behavioral: {
      category: 'Behavioral',
      questionText: 'Describe a time you had to learn an unfamiliar technology quickly or resolve a disagreement in a team project. Use the STAR structure.',
      expectedTopics: ['Situation', 'Task', 'Action', 'Measurable outcome'],
      isCoding: false
    },
    HR: {
      category: 'HR',
      questionText: `Why are you interested in the ${role} role, and what strengths from your academic or project work make you ready to contribute?`,
      expectedTopics: ['Role alignment', 'Self-awareness', 'Learning mindset'],
      isCoding: false
    },
    Technical: {
      category: 'Technical',
      questionText: `For the ${role} role, how do you approach debugging an API or UI defect from reproduction to root cause and regression testing?`,
      expectedTopics: ['Reproducibility', 'Logs/devtools', 'Root cause', 'Automated test'],
      isCoding: false
    }
  };

  const selected = [];
  for (const cat of categories) {
    if (bank[cat]) selected.push(bank[cat]);
  }
  const fallbackPool = Object.values(bank);
  let idx = 0;
  while (selected.length < count && idx < fallbackPool.length) {
    if (!selected.some((q) => q.questionText === fallbackPool[idx].questionText)) {
      selected.push(fallbackPool[idx]);
    }
    idx += 1;
  }
  return selected.slice(0, count);
}

export async function generateInterviewQuestions({ userId, job = null, role, interviewType, difficulty, categories, durationMinutes, profile }) {
  const count = Math.max(3, Math.min(10, Math.round(durationMinutes / 5)));
  const useAI = getAIConfigurationStatus().anyConfigured;

  if (!useAI) {
    return {
      questions: buildCuratedFallbackQuestions({ role, categories, difficulty, profile, count }),
      usedAI: false
    };
  }

  try {
    const prompt = `Generate ${count} realistic interview questions for a ${difficulty} candidate applying for "${role}".
Interview type: ${interviewType}
Target categories (ONLY use relevant categories): ${JSON.stringify(categories)}
Candidate projects/skills context (never invent projects): ${JSON.stringify({
  skills: [...splitList(profile.technicalSkills), ...splitList(profile.programmingLanguages)],
  projects: splitList(profile.projects)
})}
${job ? wrapUntrustedInput('job_description', job.description, 5000) : ''}

If DSA or JavaScript coding is in categories, include 1 coding question with isCoding: true, functionName, starterCode (JavaScript function), and 3 deterministic JSON testCases ([{ "input": [...args], "expected": ... }]).
Return JSON: { "questions": [{ category, questionText, expectedTopics, isCoding, functionName, starterCode, testCases }] }.`;

    const res = await generateStructuredJSON({
      userId,
      serviceName: 'interview_question_generator',
      promptVersion: 'v1',
      systemPrompt: 'You are a senior technical interviewer designing structured, fair interview questions.',
      userPrompt: prompt,
      schema: questionsResponseSchema,
      temperature: 0.35
    });

    return { questions: res.data.questions.slice(0, count), usedAI: true };
  } catch {
    return {
      questions: buildCuratedFallbackQuestions({ role, categories, difficulty, profile, count }),
      usedAI: false
    };
  }
}

export function runJavaScriptCodingTests(codeSubmission = '', functionName = '', testCases = []) {
  if (!codeSubmission || !functionName || !Array.isArray(testCases) || testCases.length === 0) {
    return { ran: false, passed: 0, total: 0, details: [] };
  }
  const details = [];
  let passed = 0;

  for (let i = 0; i < testCases.length; i += 1) {
    const tc = testCases[i];
    try {
      const sandbox = Object.create(null);
      const context = vm.createContext(sandbox);
      const argsJson = JSON.stringify(Array.isArray(tc.input) ? tc.input : [tc.input]);
      const wrapped = `
        "use strict";
        ${codeSubmission}
        if (typeof ${functionName} !== 'function') {
          throw new Error('Function ${functionName} is not defined.');
        }
        JSON.stringify(${functionName}(...${argsJson}));
      `;
      const rawActual = vm.runInContext(wrapped, context, { timeout: 500 });
      const actual = rawActual === undefined ? null : JSON.parse(rawActual);
      const ok = JSON.stringify(actual) === JSON.stringify(tc.expected);
      if (ok) passed += 1;
      details.push({ caseIndex: i + 1, passed: ok, expected: tc.expected, actual });
    } catch (error) {
      details.push({ caseIndex: i + 1, passed: false, expected: tc.expected, error: error.message });
    }
  }

  return { ran: true, passed, total: testCases.length, details };
}

function evaluateDeterministic({ question, answerText = '', testResults }) {
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  const expected = question.expectedTopics || [];
  const lower = answerText.toLowerCase();
  const coveredTopics = expected.filter((t) => lower.includes(t.toLowerCase().split(' ')[0]));

  const topicScore = expected.length ? Math.round((coveredTopics.length / expected.length) * 100) : 65;
  const lengthScore = words.length >= 60 ? 85 : words.length >= 25 ? 70 : words.length >= 10 ? 50 : 25;
  const codeScore = testResults.ran ? Math.round((testResults.passed / Math.max(1, testResults.total)) * 100) : null;

  const technicalCorrectness = codeScore !== null ? Math.round(codeScore * 0.7 + topicScore * 0.3) : topicScore;
  const conceptualUnderstanding = topicScore;
  const communication = lengthScore;
  const answerStructure = /\b(first|second|because|example|time complexity|tradeoff|situation|action|result)\b/i.test(answerText) ? 80 : 60;
  const problemSolving = codeScore !== null ? codeScore : Math.round((topicScore + answerStructure) / 2);
  const relevance = words.length >= 8 ? 80 : 35;
  const completeness = Math.round((topicScore + lengthScore) / 2);

  const overallScore = Math.round(
    (technicalCorrectness + conceptualUnderstanding + communication + answerStructure + problemSolving + relevance + completeness) / 7
  );

  return {
    technicalCorrectness,
    conceptualUnderstanding,
    communication,
    answerStructure,
    problemSolving,
    relevance,
    completeness,
    overallScore,
    feedback: words.length < 15
      ? 'Your answer is quite brief. Expand with concrete reasoning, steps, and edge cases.'
      : `Covered ${coveredTopics.length}/${expected.length || 1} key expected concept(s).`,
    strengths: coveredTopics.length ? [`Addressed relevant concept(s): ${coveredTopics.join(', ')}.`] : ['Attempted the question directly.'],
    improvements: expected.filter((t) => !coveredTopics.includes(t)).map((t) => `Elaborate further on: ${t}.`),
    modelAnswerHint: expected.length ? `Key concepts interviewers look for: ${expected.join(', ')}.` : '',
    followUpQuestionText: overallScore < 75 && question.category !== 'DSA'
      ? `Could you walk through a concrete example or edge case related to ${question.category}?`
      : ''
  };
}

export async function evaluateInterviewAnswer({ userId, question, answerText = '', codeSubmission = '' }) {
  const testResults = question.codingPrompt?.isCoding
    ? runJavaScriptCodingTests(codeSubmission || answerText, question.codingPrompt.functionName, question.codingPrompt.testCases)
    : { ran: false, passed: 0, total: 0, details: [] };

  if (!getAIConfigurationStatus().anyConfigured) {
    return {
      testResults,
      evaluation: evaluateDeterministic({ question, answerText: `${answerText}\n${codeSubmission}`, testResults }),
      usedAI: false
    };
  }

  try {
    const prompt = `Evaluate this candidate's interview response objectively on a 0-100 scale.
Do NOT evaluate voice, confidence, or personality traits not visible in text.
Question (${question.category}, ${question.difficulty}): ${question.questionText}
Expected topics: ${JSON.stringify(question.expectedTopics)}
${wrapUntrustedInput('candidate_answer', answerText, 5000)}
${codeSubmission ? wrapUntrustedInput('candidate_code', codeSubmission, 5000) : ''}
${testResults.ran ? `Automated coding test results: ${testResults.passed}/${testResults.total} passed.` : ''}

Return JSON with keys: technicalCorrectness, conceptualUnderstanding, communication, answerStructure, problemSolving, relevance, completeness, overallScore, feedback, strengths (string[]), improvements (string[]), modelAnswerHint, followUpQuestionText (string, empty if none needed).`;

    const res = await generateStructuredJSON({
      userId,
      serviceName: 'mock_interview_evaluator',
      promptVersion: 'v1',
      systemPrompt: 'You are an objective technical and HR interview evaluator.',
      userPrompt: prompt,
      schema: evaluationSchema,
      temperature: 0.2
    });

    const { followUpQuestionText, ...evalFields } = res.data;
    return {
      testResults,
      evaluation: { ...evalFields, followUpQuestionText },
      usedAI: true
    };
  } catch {
    return {
      testResults,
      evaluation: evaluateDeterministic({ question, answerText: `${answerText}\n${codeSubmission}`, testResults }),
      usedAI: false
    };
  }
}

export function buildInterviewReport({ session, interview, questions, answers }) {
  const answerByQ = new Map(answers.map((a) => [a.questionId.toString(), a]));
  const topicBuckets = new Map();
  const strengths = [];
  const weakAreas = [];
  const suggestedPractice = [];

  let totalScore = 0;
  let answeredCount = 0;

  for (const q of questions) {
    const ans = answerByQ.get(q._id.toString());
    if (!ans) continue;
    const score = ans.evaluation?.overallScore ?? 0;
    totalScore += score;
    answeredCount += 1;

    const bucket = topicBuckets.get(q.category) || { sum: 0, count: 0 };
    bucket.sum += score;
    bucket.count += 1;
    topicBuckets.set(q.category, bucket);

    if (score >= 75) {
      strengths.push(...(ans.evaluation?.strengths || []));
    } else {
      weakAreas.push(`${q.category}: ${ans.evaluation?.improvements?.[0] || 'Needs deeper explanation'}`);
      suggestedPractice.push(...(ans.evaluation?.improvements || []));
    }
  }

  const topicWisePerformance = [...topicBuckets.entries()].map(([category, b]) => ({
    category,
    averageScore: Math.round(b.sum / b.count),
    questionCount: b.count
  }));

  const overallScore = answeredCount ? Math.round(totalScore / answeredCount) : 0;
  const weakestTopic = [...topicWisePerformance].sort((a, b) => a.averageScore - b.averageScore)[0];

  return {
    sessionId: session._id,
    interviewId: interview._id,
    userId: session.userId,
    overallScore,
    topicWisePerformance,
    strengths: [...new Set(strengths)].slice(0, 6),
    weakAreas: [...new Set(weakAreas)].slice(0, 6),
    suggestedPractice: [...new Set(suggestedPractice)].slice(0, 6),
    recommendedNextInterview: weakestTopic
      ? `Focused ${weakestTopic.category} practice session (${interview.role})`
      : `Full mixed mock interview for ${interview.role}`
  };
}
