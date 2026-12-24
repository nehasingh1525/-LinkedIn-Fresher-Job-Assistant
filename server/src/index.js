import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import pdfParse from 'pdf-parse';
import crypto from 'node:crypto';

const app = express();
const port = Number(process.env.PORT || 4000);
const statuses = [
  'New Job',
  'Matched',
  'Ready to Apply',
  'Waiting for Confirmation',
  'Application Submitted',
  'Interview Scheduled',
  'Rejected',
  'Skipped',
  'Selected'
];

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const profileSchema = new mongoose.Schema({
  fullName: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, default: '' },
  college: { type: String, default: '' },
  degree: { type: String, default: '' },
  branch: { type: String, default: '' },
  graduationYear: { type: String, default: '' },
  score: { type: String, default: '' },
  technicalSkills: { type: String, default: '' },
  programmingLanguages: { type: String, default: '' },
  projects: { type: String, default: '' },
  preferredRoles: { type: String, default: '' },
  preferredLocations: { type: String, default: '' },
  expectedSalary: { type: String, default: '' },
  resumeName: { type: String, default: '' },
  resumeData: { type: Buffer, default: null },
  resumeText: { type: String, default: '' }
}, { _id: false });

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  profile: { type: profileSchema, default: () => ({}) }
}, { timestamps: true });

const jobSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  company: { type: String, default: 'Company not specified' },
  location: { type: String, default: 'Not specified' },
  description: { type: String, required: true },
  linkedinUrl: { type: String, default: '' },
  fingerprint: { type: String, required: true },
  status: { type: String, enum: statuses, default: 'New Job' },
  match: { type: mongoose.Schema.Types.Mixed, default: null },
  preparation: { type: mongoose.Schema.Types.Mixed, default: null },
  submittedConfirmedAt: { type: Date, default: null }
}, { timestamps: true });
jobSchema.index({ owner: 1, fingerprint: 1 }, { unique: true });

const User = mongoose.model('User', userSchema);
const Job = mongoose.model('Job', jobSchema);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, done) => {
    if (file.mimetype !== 'application/pdf' || !file.originalname.toLowerCase().endsWith('.pdf')) {
      const error = new Error('Resume must be a PDF file.');
      error.status = 400;
      return done(error);
    }
    return done(null, true);
  }
});

function setSessionCookie(res, userId) {
  const token = jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie('session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies.session;
    if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) return res.status(401).json({ error: 'Your session is no longer valid. Please sign in again.' });
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    }
    return next(error);
  }
}

function safeProfile(profile) {
  const result = profile.toObject ? profile.toObject() : { ...profile };
  delete result.resumeData;
  delete result.resumeText;
  return result;
}

const splitWords = (value = '') => value.split(/[,;\n|]/).map((item) => item.trim()).filter(Boolean);
const normalized = (value = '') => value.toLowerCase().replace(/[^a-z0-9+#]/g, ' ').replace(/\s+/g, ' ').trim();
const includesPhrase = (text, phrase) => ` ${normalized(text)} `.includes(` ${normalized(phrase)} `);
const experiencePattern = /(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:relevant\s+)?experience/gi;
const skillCatalog = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'SQL',
  'HTML', 'CSS', 'React', 'Angular', 'Vue', 'Node.js', 'Express', 'MongoDB',
  'PostgreSQL', 'MySQL', 'AWS', 'Azure', 'Google Cloud', 'Docker', 'Kubernetes',
  'Git', 'REST API', 'Machine Learning', 'Data Analysis', 'Excel', 'Tableau', 'Power BI'
];

function calculateMatch(description, profile, title = '', location = '') {
  const text = normalized(`${title} ${description}`);
  const locationText = `${location} ${description}`;
  const resumeText = normalized(profile.resumeText || '');
  const resumeSkills = skillCatalog.filter((skill) => includesPhrase(resumeText, skill));
  const candidateSkills = [...splitWords(profile.technicalSkills), ...splitWords(profile.programmingLanguages), ...resumeSkills]
    .map(normalized).filter(Boolean);
  const requiredSkills = skillCatalog.filter((skill) => includesPhrase(text, skill));
  const matchedSkills = requiredSkills.filter((skill) =>
    candidateSkills.some((candidateSkill) => includesPhrase(candidateSkill, skill))
  );
  const missingSkills = requiredSkills.filter((skill) => !matchedSkills.includes(skill));
  const detected = [...description.matchAll(experiencePattern)].map((match) => Number(match[1]));
  const maxExperience = detected.length ? Math.max(...detected) : null;
  const fresherTerms = /\b(fresher|entry[- ]level|graduate|new grad|intern(?:ship)?)\b/i.test(description);
  const roleTerms = splitWords(profile.preferredRoles);
  const roleMatch = roleTerms.length === 0 || roleTerms.some((role) => includesPhrase(text, role));
  const locationTerms = splitWords(profile.preferredLocations);
  const locationMatch = locationTerms.length === 0 ? null : locationTerms.some((preferredLocation) => includesPhrase(locationText, preferredLocation));
  const educationTerms = [profile.degree, profile.branch].filter(Boolean);
  const educationMatch = educationTerms.length === 0 || educationTerms.some((term) => includesPhrase(description, term));
  const graduationYear = Number(profile.graduationYear);
  const graduationRequirement = description.match(/(?:graduat\w*|class of|batch of|passing out|expected to graduate)[^.!?\n]{0,60}\b20\d{2}\b/ig) || [];
  const yearMentioned = profile.graduationYear && graduationRequirement.some((requirement) => requirement.includes(profile.graduationYear));
  const hasGraduationRequirement = graduationRequirement.length > 0;
  const experienceCompatible = maxExperience === null || maxExperience <= 1 || fresherTerms;
  const unclear = maxExperience === null && !fresherTerms;
  const salaryDisclosed = /\b(?:salary|compensation|ctc|stipend|pay|lpa|per annum)\b|₹/i.test(description);
  let score = 35;
  if (roleMatch) score += 15;
  if (locationMatch === true) score += 5;
  if (locationMatch === false) score -= 5;
  if (educationMatch) score += 10;
  if (experienceCompatible) score += 15;
  if (requiredSkills.length) score += Math.round((matchedSkills.length / requiredSkills.length) * 25);
  else if (candidateSkills.some((skill) => includesPhrase(text, skill))) score += 15;
  if (graduationYear && yearMentioned) score += 5;
  if (!experienceCompatible) score -= 35;
  const reasons = [];
  if (roleMatch) reasons.push('The role aligns with your stated job preferences.');
  if (matchedSkills.length) reasons.push(`Your profile lists relevant skills: ${matchedSkills.slice(0, 6).join(', ')}.`);
  if (locationMatch === true) reasons.push('The description includes one of your preferred locations.');
  if (locationMatch === false) reasons.push('The listed location may not match your preferences; verify whether remote or relocation options are available.');
  if (educationMatch && educationTerms.length) reasons.push('Your education details appear relevant to the description.');
  if (fresherTerms) reasons.push('The description uses fresher, graduate, entry-level, or internship language.');
  if (yearMentioned) reasons.push(`The description mentions your graduation year (${graduationYear}).`);
  if (unclear) reasons.push('The experience level is not clearly stated; review the original listing.');
  if (!educationMatch) reasons.push('The description may require a different degree or branch; verify eligibility.');
  if (profile.expectedSalary && !salaryDisclosed) reasons.push('Salary was not found in the pasted description; compare compensation on the original listing.');
  if (profile.expectedSalary && salaryDisclosed) reasons.push('Compensation is mentioned; compare the stated pay with your expectation.');
  return {
    score: Math.max(0, Math.min(100, score)),
    requiredSkills,
    matchedSkills,
    missingSkills,
    experienceRequired: maxExperience === null ? (fresherTerms ? 'Fresher / entry-level stated' : 'Unclear') : `${maxExperience}+ year(s) detected`,
    educationEligible: educationMatch,
    graduationYearEligible: !graduationYear || !hasGraduationRequirement || Boolean(yearMentioned),
    experienceCompatible,
    locationCompatible: locationMatch,
    salaryDisclosure: profile.expectedSalary ? (salaryDisclosed ? 'Pay mentioned; verify against your expectation' : 'Pay not disclosed') : 'No salary expectation set',
    unclearRequirements: unclear || !educationMatch || Boolean(graduationYear && hasGraduationRequirement && !yearMentioned),
    reasons
  };
}

async function llmJson(prompt) {
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error('AI preparation requires OPENAI_API_KEY. Add it to server/.env to enable generated application materials.');
    error.status = 503;
    throw error;
  }
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Return valid JSON only. Never invent candidate credentials, experience, skills, metrics, projects, or qualifications. Use only facts supplied in the candidate profile; mark absent information as a question or omit it.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.3
    })
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error?.message || 'The AI provider could not prepare this application.');
    error.status = 502;
    throw error;
  }
  try {
    return JSON.parse(data.choices[0].message.content);
  } catch {
    const error = new Error('The AI provider returned an invalid response. Please try again.');
    error.status = 502;
    throw error;
  }
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { email, password, fullName } = req.body;
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!password || password.length < 10) return res.status(400).json({ error: 'Password must be at least 10 characters.' });
    const exists = await User.exists({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ error: 'An account with this email already exists.' });
    const user = await User.create({
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
      profile: { email: email.toLowerCase(), fullName: fullName || '' }
    });
    setSessionCookie(res, user._id.toString());
    return res.status(201).json({ user: { email: user.email, profile: safeProfile(user.profile) } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const user = await User.findOne({ email: String(req.body.email || '').toLowerCase() });
    if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    setSessionCookie(res, user._id.toString());
    return res.json({ user: { email: user.email, profile: safeProfile(user.profile) } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: { email: req.user.email, profile: safeProfile(req.user.profile) } });
});

app.get('/api/profile', requireAuth, (req, res) => res.json({ profile: safeProfile(req.user.profile) }));

app.put('/api/profile', requireAuth, async (req, res, next) => {
  try {
    const allowed = [
      'fullName', 'email', 'phone', 'college', 'degree', 'branch', 'graduationYear', 'score',
      'technicalSkills', 'programmingLanguages', 'projects', 'preferredRoles', 'preferredLocations', 'expectedSalary'
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) req.user.profile[key] = String(req.body[key]).slice(0, 5000);
    }
    if (req.body.email && !/^\S+@\S+\.\S+$/.test(req.body.email)) {
      return res.status(400).json({ error: 'Enter a valid profile email address.' });
    }
    await req.user.save();
    return res.json({ profile: safeProfile(req.user.profile) });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/profile/resume', requireAuth, upload.single('resume'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a PDF resume to upload.' });
    let parsed;
    try {
      parsed = await pdfParse(req.file.buffer);
    } catch {
      return res.status(400).json({ error: 'This PDF could not be read. Please upload a valid, text-based PDF.' });
    }
    req.user.profile.resumeName = req.file.originalname.slice(0, 200);
    req.user.profile.resumeData = req.file.buffer;
    req.user.profile.resumeText = parsed.text.slice(0, 30000);
    await req.user.save();
    return res.json({ profile: safeProfile(req.user.profile) });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/profile/resume', requireAuth, (req, res) => {
  if (!req.user.profile.resumeData) return res.status(404).json({ error: 'No resume has been uploaded.' });
  res.type('application/pdf');
  res.set('Content-Disposition', `inline; filename="${req.user.profile.resumeName.replace(/[\r\n"\\]/g, '')}"`);
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(req.user.profile.resumeData);
});

app.post('/api/jobs/analyze', requireAuth, async (req, res, next) => {
  try {
    const { title, company, location, description, linkedinUrl } = req.body;
    if (!description || String(description).trim().length < 50) {
      return res.status(400).json({ error: 'Paste a job description with at least 50 characters.' });
    }
    if (linkedinUrl) {
      let parsedUrl;
      try { parsedUrl = new URL(linkedinUrl); } catch { return res.status(400).json({ error: 'Enter a valid LinkedIn job URL.' }); }
      if (parsedUrl.protocol !== 'https:' || !['linkedin.com', 'www.linkedin.com'].includes(parsedUrl.hostname) || !parsedUrl.pathname.startsWith('/jobs/')) {
        return res.status(400).json({ error: 'Only original LinkedIn Jobs URLs are supported.' });
      }
    }
    const cleanDescription = String(description).slice(0, 20000);
    const cleanTitle = String(title || 'Untitled role').slice(0, 200);
    const cleanCompany = String(company || 'Company not specified').slice(0, 200);
    const cleanLocation = String(location || 'Not specified').slice(0, 200);
    const fingerprint = crypto.createHash('sha256')
      .update(`${normalized(cleanTitle)}|${normalized(cleanCompany)}|${normalized(cleanDescription)}`)
      .digest('hex');
    let job = await Job.findOne({ owner: req.user._id, fingerprint });
    if (job) return res.status(200).json({ job, duplicate: true });
    const match = calculateMatch(cleanDescription, req.user.profile, cleanTitle, cleanLocation);
    const suitable = match.score >= 50 && match.experienceCompatible && match.educationEligible && match.graduationYearEligible;
    job = await Job.create({
      owner: req.user._id,
      title: cleanTitle,
      company: cleanCompany,
      location: cleanLocation,
      description: cleanDescription,
      linkedinUrl: linkedinUrl || '',
      fingerprint,
      match,
      status: suitable ? 'Matched' : 'New Job'
    });
    return res.status(201).json({ job, duplicate: false });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/jobs', requireAuth, async (req, res, next) => {
  try {
    const filter = { owner: req.user._id };
    if (req.query.status && statuses.includes(req.query.status)) filter.status = req.query.status;
    const jobs = await Job.find(filter).sort({ createdAt: -1 }).limit(200);
    return res.json({ jobs });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/jobs/:id', requireAuth, async (req, res, next) => {
  try {
    const job = await Job.findOne({ _id: req.params.id, owner: req.user._id });
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    return res.json({ job });
  } catch (error) {
    return next(error);
  }
});

app.patch('/api/jobs/:id/status', requireAuth, async (req, res, next) => {
  try {
    const { status, submissionConfirmed } = req.body;
    if (!statuses.includes(status)) return res.status(400).json({ error: 'Choose a valid application status.' });
    if (status === 'Application Submitted' && submissionConfirmed !== true) {
      return res.status(400).json({ error: 'Confirm that you manually submitted the application before updating this status.' });
    }
    const update = { status };
    if (status === 'Application Submitted') update.submittedConfirmedAt = new Date();
    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    );
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    return res.json({ job });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/jobs/:id/prepare', requireAuth, async (req, res, next) => {
  try {
    if (req.body.aiDataConsent !== true) {
      return res.status(400).json({ error: 'Explicitly approve sharing the listed profile and job details with the configured AI provider before preparation.' });
    }
    const job = await Job.findOne({ _id: req.params.id, owner: req.user._id });
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (!req.user.profile.fullName) return res.status(400).json({ error: 'Add your name to your profile before preparing application materials.' });
    const facts = {
      fullName: req.user.profile.fullName,
      education: [req.user.profile.degree, req.user.profile.branch, req.user.profile.college, req.user.profile.graduationYear].filter(Boolean),
      skills: [...splitWords(req.user.profile.technicalSkills), ...splitWords(req.user.profile.programmingLanguages)],
      projects: splitWords(req.user.profile.projects),
      resumeExcerpt: req.user.profile.resumeText.slice(0, 6000)
    };
    const prepared = await llmJson(`Prepare truthful application materials for this fresher candidate.
Candidate facts (the only permitted source of candidate claims): ${JSON.stringify(facts)}
Job title: ${job.title}
Company: ${job.company}
Location: ${job.location}
Job description: ${job.description.slice(0, 10000)}
Return JSON with exactly these keys: coverLetter (string), recruiterMessage (string), applicationAnswers (array of objects with question and answer), resumeImprovements (array of strings).
Use concise professional language. Do not claim experience. For unknown application answer information, state that the candidate should fill it in rather than guessing. Resume improvements must be suggestions, not fabricated resume content.`);
    job.preparation = prepared;
    if (job.status === 'Matched' || job.status === 'New Job') job.status = 'Ready to Apply';
    await job.save();
    return res.json({ job });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/dashboard', requireAuth, async (req, res, next) => {
  try {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const suitableMatch = {
      $and: [
        { $gte: ['$match.score', 50] },
        { $ne: ['$match.experienceCompatible', false] },
        { $ne: ['$match.educationEligible', false] },
        { $ne: ['$match.graduationYearEligible', false] }
      ]
    };
    const aggregate = await Job.aggregate([
      { $match: { owner: req.user._id } },
      { $group: {
        _id: null,
        totalJobs: { $sum: 1 },
        dailyRecommendations: { $sum: { $cond: [{ $and: [suitableMatch, { $gte: ['$createdAt', today] }] }, 1, 0] } },
        relevantJobs: { $sum: { $cond: [suitableMatch, 1, 0] } },
        highMatchJobs: { $sum: { $cond: [{ $and: [suitableMatch, { $gte: ['$match.score', 80] }] }, 1, 0] } },
        applicationsSubmitted: { $sum: { $cond: [{ $eq: ['$status', 'Application Submitted'] }, 1, 0] } },
        interviews: { $sum: { $cond: [{ $eq: ['$status', 'Interview Scheduled'] }, 1, 0] } },
        rejections: { $sum: { $cond: [{ $eq: ['$status', 'Rejected'] }, 1, 0] } }
      } }
    ]);
    const recentJobs = await Job.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(5).select('title company location status match.score createdAt');
    return res.json({ stats: aggregate[0] || { totalJobs: 0, dailyRecommendations: 0, relevantJobs: 0, highMatchJobs: 0, applicationsSubmitted: 0, interviews: 0, rejections: 0 }, recentJobs });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Resume file must be 5 MB or smaller.' : error.message });
  }
  return res.status(error.status || 500).json({ error: error.status ? error.message : 'An unexpected server error occurred.' });
});

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must contain at least 32 characters. Set a private random value in server/.env.');
  process.exit(1);
}

try {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/linkedin_fresher_assistant');
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
} catch (error) {
  console.error('Could not connect to MongoDB:', error.message);
  process.exit(1);
}
