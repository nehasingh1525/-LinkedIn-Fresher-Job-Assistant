import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Document, Packer, Paragraph } from 'docx';
import { startTestDatabase } from './helpers/testDb.js';
import { createApp } from '../src/app.js';
import { ensureDefaultJobSources } from '../src/services/jobs/jobDiscoveryService.js';
import { exportResumeToPdfBuffer } from '../src/services/ai/resumeIntelligenceService.js';

let db;
let app;

beforeAll(async () => {
  db = await startTestDatabase();
  app = createApp();
});

beforeEach(async () => {
  await db.clear();
  await ensureDefaultJobSources();
});

afterAll(async () => {
  await db.stop();
});

async function registerAgent(email = 'candidate@nextstep.test', password = 'StrongPassword123!', fullName = 'Aanya Sharma') {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ email, password, fullName });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user };
}

describe('NextStep API Integration Tests', () => {
  it('enforces auth, registration, login, password reset, sessions, and logout', async () => {
    const unauth = await request(app).get('/api/profile');
    expect(unauth.status).toBe(401);

    const { agent } = await registerAgent();

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('candidate@nextstep.test');

    const sessionsRes = await agent.get('/api/auth/sessions');
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.sessions.length).toBeGreaterThanOrEqual(1);

    const forgotRes = await request(app).post('/api/auth/forgot-password').send({ email: 'candidate@nextstep.test' });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.devResetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: forgotRes.body.devResetToken,
      password: 'NewStrongPassword456!'
    });
    expect(resetRes.status).toBe(200);

    const loginRes = await agent.post('/api/auth/login').send({
      email: 'candidate@nextstep.test',
      password: 'NewStrongPassword456!'
    });
    expect(loginRes.status).toBe(200);

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('rejects cross-origin CSRF mutations', async () => {
    const { agent } = await registerAgent();
    const res = await agent
      .put('/api/profile')
      .set('Origin', 'https://evil.example.com')
      .send({ fullName: 'Attacker' });
    expect(res.status).toBe(403);
  });

  it('supports profile updates, DOCX & PDF resume upload, spoofed file rejection, ATS check, tailoring, and export', async () => {
    const { agent } = await registerAgent();

    const profileRes = await agent.put('/api/profile').send({
      fullName: 'Aanya Sharma',
      email: 'candidate@nextstep.test',
      degree: 'B.Tech',
      branch: 'Computer Science',
      graduationYear: '2026',
      technicalSkills: 'React, Node.js, SQL, Git',
      programmingLanguages: 'JavaScript, Python',
      projects: 'Built NextStep task tracker with React and Express',
      preferredRoles: 'Software Engineer',
      preferredLocations: 'Bengaluru, Remote'
    });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.profile.degree).toBe('B.Tech');

    // Reject spoofed file claiming to be PDF
    const fakePdf = await agent
      .post('/api/resumes/upload')
      .attach('resume', Buffer.from('MZ_FAKE_EXECUTABLE'), { filename: 'bad.pdf', contentType: 'application/pdf' });
    expect(fakePdf.status).toBe(400);

    // Upload genuine DOCX
    const docxDoc = new Document({
      sections: [{
        children: [
          new Paragraph('Aanya Sharma'),
          new Paragraph('aanya@example.com | 9876543210'),
          new Paragraph('Skills: JavaScript, React, Node.js, SQL, Git'),
          new Paragraph('Education: B.Tech Computer Science 2026'),
          new Paragraph('Projects'),
          new Paragraph('- Built full-stack web dashboard using React and Express')
        ]
      }]
    });
    const docxBuf = await Packer.toBuffer(docxDoc);
    const docxUpload = await agent
      .post('/api/resumes/upload')
      .attach('resume', docxBuf, {
        filename: 'aanya_resume.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    expect(docxUpload.status).toBe(201);
    expect(docxUpload.body.resume.parsedData.skills).toContain('React');
    const resumeId = docxUpload.body.resume._id;

    // Upload genuine PDF generated via pdfkit
    const pdfBuf = await exportResumeToPdfBuffer({
      header: { fullName: 'Aanya Sharma', email: 'aanya@example.com', phone: '9876543210' },
      summary: 'CS fresher skilled in React, Node.js, SQL',
      skills: ['React', 'Node.js', 'SQL'],
      education: [{ degree: 'B.Tech', branch: 'CS', graduationYear: '2026' }]
    });
    const pdfUpload = await agent
      .post('/api/resumes/upload')
      .attach('resume', pdfBuf, { filename: 'aanya.pdf', contentType: 'application/pdf' });
    expect(pdfUpload.status).toBe(201);

    // Analyze a job and tailor resume deterministically
    const jobRes = await agent.post('/api/jobs/analyze').send({
      title: 'Junior Software Engineer',
      company: 'Acme Tech',
      location: 'Bengaluru (Remote)',
      linkedinUrl: 'https://www.linkedin.com/jobs/view/123456789/',
      description: 'Looking for a fresher B.Tech Computer Science graduate (Class of 2026) skilled in JavaScript, React, Node.js, SQL, Docker. 0-1 years experience.'
    });
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.job._id;

    const atsRes = await agent.post(`/api/resumes/${resumeId}/ats`).send({ jobId });
    expect(atsRes.status).toBe(200);
    expect(atsRes.body.atsReport.missingKeywords).toContain('Docker');

    const tailorRes = await agent.post(`/api/resumes/${resumeId}/tailor`).send({ jobId, useAI: false });
    expect(tailorRes.status).toBe(201);
    const versionId = tailorRes.body.version._id;

    // Export tailored version as PDF and DOCX
    const exportPdf = await agent.get(`/api/resumes/versions/${versionId}/export?format=pdf`);
    expect(exportPdf.status).toBe(200);
    expect(exportPdf.headers['content-type']).toContain('application/pdf');

    const exportDocx = await agent.get(`/api/resumes/versions/${versionId}/export?format=docx`);
    expect(exportDocx.status).toBe(200);
    expect(exportDocx.headers['content-type']).toContain('wordprocessingml.document');
  });

  it('handles job discovery, duplicate prevention, save/bookmark, and mandatory eligibility separation', async () => {
    const { agent } = await registerAgent();
    await agent.put('/api/profile').send({
      degree: 'B.Tech',
      branch: 'Computer Science',
      graduationYear: '2026',
      yearsOfExperience: 0,
      technicalSkills: 'JavaScript, React, Node.js, SQL, Docker',
      preferredRoles: 'Software Engineer',
      preferredLocations: 'Remote'
    });

    // Reject non-LinkedIn URL in linkedinUrl field
    const badUrl = await agent.post('/api/jobs/analyze').send({
      title: 'Engineer',
      linkedinUrl: 'https://evil.com/jobs/1',
      description: 'Software engineering role requiring JavaScript, React, Node.js, SQL and Docker for backend systems.'
    });
    expect(badUrl.status).toBe(400);

    // High skill match BUT requires 5+ years experience -> must report Not Eligible!
    const seniorJob = await agent.post('/api/jobs/analyze').send({
      title: 'Senior Software Engineer',
      company: 'Scale Corp',
      location: 'Remote',
      description: 'Requires 5+ years of experience building distributed apps with JavaScript, React, Node.js, SQL, Docker.'
    });
    expect(seniorJob.status).toBe(201);
    expect(seniorJob.body.jobMatch.eligibilityStatus).toBe('Not Eligible');

    // Duplicate detection
    const dupRes = await agent.post('/api/jobs/analyze').send({
      title: 'Senior Software Engineer',
      company: 'Scale Corp',
      location: 'Remote',
      description: 'Requires 5+ years of experience building distributed apps with JavaScript, React, Node.js, SQL, Docker.'
    });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.duplicate).toBe(true);

    // Save + Discover filtering
    await agent.post(`/api/jobs/${seniorJob.body.job._id}/save`).send({ isSaved: true, isBookmarked: true });
    const discoverRes = await agent.get('/api/jobs/discover?savedOnly=true&workMode=remote');
    expect(discoverRes.status).toBe(200);
    expect(discoverRes.body.items.length).toBe(1);
    expect(discoverRes.body.items[0].isBookmarked).toBe(true);
  });

  it('enforces AI consent, manual application confirmation, interview coding tests, roadmaps, analytics, and admin RBAC', async () => {
    const { agent: candidateAgent } = await registerAgent('user1@nextstep.test');
    const { agent: adminAgent } = await registerAgent('admin@nextstep.test');

    await candidateAgent.put('/api/profile').send({
      fullName: 'Rahul Verma',
      technicalSkills: 'JavaScript, React, SQL',
      projects: 'E-commerce API project'
    });

    const jobRes = await candidateAgent.post('/api/jobs/analyze').send({
      title: 'Backend Developer Intern',
      company: 'CloudFlow',
      location: 'Remote',
      description: 'Fresher internship requiring JavaScript, Node.js, SQL, and REST API knowledge. Great for 2026 graduates.'
    });
    const jobId = jobRes.body.job._id;

    // Application lifecycle
    const appCreate = await candidateAgent.post('/api/applications').send({ jobId, status: 'Preparing' });
    expect(appCreate.status).toBe(201);
    const appId = appCreate.body.application._id;

    // Reject AI generation without explicit consent
    const noConsent = await candidateAgent.post(`/api/applications/${appId}/generate`).send({ aiDataConsent: false });
    expect(noConsent.status).toBe(400);

    // With consent but no AI API key configured -> explicit 503 setup message
    const noKey = await candidateAgent.post(`/api/applications/${appId}/generate`).send({ aiDataConsent: true });
    expect(noKey.status).toBe(503);

    // Reject Applied without submissionConfirmed
    const unconfirmed = await candidateAgent.patch(`/api/applications/${appId}/status`).send({ status: 'Applied' });
    expect(unconfirmed.status).toBe(400);

    // Confirm manual submission
    const confirmed = await candidateAgent.patch(`/api/applications/${appId}/status`).send({
      status: 'Applied',
      submissionConfirmed: true
    });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.application.submissionConfirmed).toBe(true);

    // Interview session with coding test evaluation
    const sessionRes = await candidateAgent.post('/api/interviews/sessions').send({
      jobId,
      role: 'Backend Developer Intern',
      interviewType: 'dsa',
      difficulty: 'fresher',
      durationMinutes: 15
    });
    expect(sessionRes.status).toBe(201);
    const sessionId = sessionRes.body.session._id;
    const codingQ = sessionRes.body.questions.find((q) => q.codingPrompt?.isCoding) || sessionRes.body.questions[0];

    const ansRes = await candidateAgent.post(`/api/interviews/sessions/${sessionId}/answer`).send({
      questionId: codingQ._id,
      answerText: 'Using a hash map gives O(n) time complexity and O(n) space complexity.',
      codeSubmission: codingQ.codingPrompt?.isCoding
        ? 'function twoSumIndices(nums, target) { const seen = new Map(); for (let i = 0; i < nums.length; i++) { const need = target - nums[i]; if (seen.has(need)) return [seen.get(need), i]; seen.set(nums[i], i); } return []; }'
        : ''
    });
    expect(ansRes.status).toBe(200);
    if (codingQ.codingPrompt?.isCoding) {
      expect(ansRes.body.answer.testResults.passed).toBe(3);
    }

    const completeRes = await candidateAgent.post(`/api/interviews/sessions/${sessionId}/complete`).send({});
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.report.overallScore).toBeGreaterThan(0);

    // Learning roadmap & progress
    const rmRes = await candidateAgent.post('/api/roadmaps').send({
      targetJobId: jobId,
      targetRole: 'Backend Developer Intern',
      dailyGoalMinutes: 60,
      totalWeeks: 2
    });
    expect(rmRes.status).toBe(201);
    const milestone = rmRes.body.milestones[0];
    const task = milestone.dailyTasks[0];

    const toggleRes = await candidateAgent.patch(`/api/roadmaps/milestones/${milestone._id}/tasks/${task._id}`).send({ completed: true });
    expect(toggleRes.status).toBe(200);
    expect(toggleRes.body.roadmap.completionPercentage).toBeGreaterThan(0);

    const progRes = await candidateAgent.post(`/api/roadmaps/${rmRes.body.roadmap._id}/progress`).send({
      skillName: 'Node.js',
      hoursLogged: 2,
      notes: 'Built REST API module'
    });
    expect(progRes.status).toBe(201);

    // Analytics overview reflects real DB records
    const analyticsRes = await candidateAgent.get('/api/analytics/overview?days=30');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.kpis.applicationsSubmitted).toBe(1);
    expect(analyticsRes.body.kpis.totalLearningHours).toBe(2);

    // Admin RBAC check
    const candidateAdminTry = await candidateAgent.get('/api/admin/overview');
    expect(candidateAdminTry.status).toBe(403);

    const adminOverview = await adminAgent.get('/api/admin/overview');
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.systemStats.totalUsers).toBe(2);

    // Privacy check: admin users list must not expose resumeData or profile text
    const adminUsers = await adminAgent.get('/api/admin/users');
    expect(adminUsers.status).toBe(200);
    expect(adminUsers.body.users[0].profile).toBeUndefined();
    expect(adminUsers.body.users[0].passwordHash).toBeUndefined();
  });
});
