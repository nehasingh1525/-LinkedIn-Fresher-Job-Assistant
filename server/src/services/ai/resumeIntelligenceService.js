import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import mammoth from 'mammoth';
import PDFDocument from 'pdfkit';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { z } from 'zod';
import { extractSkillsFromText, normalizeText, splitList } from '../../utils/skills.js';
import { generateStructuredJSON, getAIConfigurationStatus, wrapUntrustedInput } from './aiProvider.js';
import { analyzeJobDescriptionDeterministic } from './jobDescriptionAnalyzer.js';

const tailoredDraftSchema = z.object({
  summary: z.string(),
  skills: z.array(z.string()),
  experienceBullets: z.array(z.object({
    company: z.string(),
    role: z.string(),
    bullets: z.array(z.string())
  })).default([]),
  projects: z.array(z.object({
    title: z.string(),
    description: z.string(),
    technologies: z.array(z.string()).default([])
  })).default([]),
  changesMade: z.array(z.string()).default([]),
  traceabilityNotes: z.array(z.string()).default([])
});

export function validateResumeBuffer(file) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    const err = new Error('Please choose a PDF or DOCX resume file.');
    err.status = 400;
    throw err;
  }
  const name = (file.originalname || '').toLowerCase();
  const isPdf = name.endsWith('.pdf') || file.mimetype === 'application/pdf';
  const isDocx = name.endsWith('.docx') || file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  if (!isPdf && !isDocx) {
    const err = new Error('Only PDF and DOCX resume files are supported.');
    err.status = 400;
    throw err;
  }

  // Magic-byte verification so executable/spoofed files are rejected
  const head = file.buffer.subarray(0, 4);
  if (isPdf && head.toString('utf8') !== '%PDF') {
    const err = new Error('Invalid PDF signature. Please upload a genuine PDF file.');
    err.status = 400;
    throw err;
  }
  if (isDocx && !(head[0] === 0x50 && head[1] === 0x4b)) {
    const err = new Error('Invalid DOCX signature. Please upload a genuine DOCX file.');
    err.status = 400;
    throw err;
  }

  return { format: isPdf ? 'pdf' : 'docx', mimeType: isPdf ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
}

export async function extractResumeText(buffer, format) {
  if (format === 'pdf') {
    const parsed = await pdfParse(buffer);
    return (parsed.text || '').trim();
  }
  const res = await mammoth.extractRawText({ buffer });
  return (res.value || '').trim();
}

export function parseResumeTextDeterministic(rawText = '') {
  const text = String(rawText || '').replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{4}/);
  const linkMatches = text.match(/https?:\/\/[^\s)]+/gi) || [];

  const skills = extractSkillsFromText(text);

  // Extract section blocks by common resume headings
  const headingPattern = /^(summary|objective|profile|education|academic|experience|work experience|internships?|projects?|skills|technical skills|certifications?|achievements?)\s*:?$/i;
  const sections = {};
  let currentSection = 'header';
  sections[currentSection] = [];
  for (const line of lines) {
    if (headingPattern.test(line)) {
      currentSection = line.toLowerCase().replace(/[:s]+$/, '');
      sections[currentSection] = sections[currentSection] || [];
    } else {
      sections[currentSection].push(line);
    }
  }

  const educationLines = [
    ...(sections.education || []),
    ...(sections.academic || [])
  ];
  const projectLines = [
    ...(sections.project || []),
    ...(sections.projects || [])
  ];
  const certLines = [
    ...(sections.certification || []),
    ...(sections.certifications || [])
  ];
  const expLines = [
    ...(sections.experience || []),
    ...(sections['work experience'] || []),
    ...(sections.internship || []),
    ...(sections.internships || [])
  ];

  const headerLines = sections.header || [];
  const fullName = headerLines[0] && !headerLines[0].includes('@') ? headerLines[0].slice(0, 80) : '';

  return {
    contact: {
      fullName,
      email: emailMatch ? emailMatch[0] : '',
      phone: phoneMatch ? phoneMatch[0].trim() : '',
      location: '',
      links: [...new Set(linkMatches)].slice(0, 6)
    },
    summary: (sections.summary || sections.objective || sections.profile || []).join(' ').slice(0, 1000),
    skills,
    education: educationLines.slice(0, 15).map((line) => ({ raw: line })),
    projects: projectLines.slice(0, 20).map((line) => ({ title: line.slice(0, 140), description: line })),
    certifications: certLines.slice(0, 15),
    experience: expLines.slice(0, 20).map((line) => ({ raw: line }))
  };
}

export function analyzeATS({ rawText = '', parsedData = {}, job = null }) {
  const text = String(rawText || '');
  const words = text.trim() ? text.trim().split(/\s+/) : [];
  const wordCount = words.length;

  // Section completeness
  const hasContactEmail = Boolean(parsedData?.contact?.email || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text));
  const hasPhone = Boolean(parsedData?.contact?.phone || /\d{10}/.test(text.replace(/\D/g, '')));
  const hasSkillsSection = /\b(skills|technologies|technical stack)\b/i.test(text) || (parsedData?.skills?.length > 0);
  const hasEducationSection = /\b(education|b\.?tech|bachelor|university|college|degree)\b/i.test(text);
  const hasProjectsSection = /\b(projects?|built|developed|implemented)\b/i.test(text);
  const hasExperienceOrInternship = /\b(experience|internship|intern|worked|employment)\b/i.test(text);

  const sectionChecks = [
    { name: 'Email address', passed: hasContactEmail },
    { name: 'Phone number', passed: hasPhone },
    { name: 'Skills section', passed: hasSkillsSection },
    { name: 'Education section', passed: hasEducationSection },
    { name: 'Projects / practical work', passed: hasProjectsSection },
    { name: 'Experience / internships', passed: hasExperienceOrInternship }
  ];
  const completenessScore = Math.round((sectionChecks.filter((c) => c.passed).length / sectionChecks.length) * 100);

  // Formatting & bullet quality checks
  const bulletLines = text.split('\n').filter((l) => /^\s*[-•*]\s+/.test(l));
  const actionVerbRegex = /\b(built|developed|designed|implemented|optimized|created|led|analyzed|automated|reduced|improved|deployed|tested|architected)\b/i;
  const actionVerbBullets = bulletLines.filter((b) => actionVerbRegex.test(b)).length;
  const formattingIssues = [];
  if (wordCount < 120) formattingIssues.push('Resume text is very brief (<120 words); expand project outcomes and skills.');
  if (wordCount > 1200) formattingIssues.push('Resume exceeds ~1200 words; aim for a concise 1–2 page layout for fresher roles.');
  if (!hasContactEmail) formattingIssues.push('No valid email address detected in extracted text.');
  if (!hasPhone) formattingIssues.push('No phone number detected in extracted text.');
  if (bulletLines.length === 0) formattingIssues.push('Use clear bullet points (• or -) for projects and experience so ATS parsers segment achievements reliably.');
  if (bulletLines.length > 0 && actionVerbBullets === 0) formattingIssues.push('Start bullets with strong action verbs (e.g. Built, Implemented, Optimized, Tested).');

  const formattingScore = Math.max(20, 100 - formattingIssues.length * 15);

  // Job-specific keyword coverage
  let requiredKeywords = [];
  let matchedKeywords = [];
  let missingKeywords = [];
  let keywordCoverageScore = 70;
  if (job?.description) {
    const jdInfo = analyzeJobDescriptionDeterministic({ title: job.title, location: job.location, description: job.description });
    requiredKeywords = [...new Set([...jdInfo.requiredSkills, ...jdInfo.preferredSkills])];
    const normResume = normalizeText(text);
    matchedKeywords = requiredKeywords.filter((kw) => normResume.includes(normalizeText(kw)));
    missingKeywords = requiredKeywords.filter((kw) => !matchedKeywords.includes(kw));
    keywordCoverageScore = requiredKeywords.length
      ? Math.round((matchedKeywords.length / requiredKeywords.length) * 100)
      : 75;
  } else {
    matchedKeywords = parsedData?.skills || extractSkillsFromText(text);
    keywordCoverageScore = Math.min(100, matchedKeywords.length * 10);
  }

  const overallScore = Math.round(completenessScore * 0.35 + formattingScore * 0.3 + keywordCoverageScore * 0.35);

  return {
    disclaimer: 'This is a structural, keyword, and section-completeness analysis generated by NextStep—not an external ATS vendor score.',
    overallScore,
    wordCount,
    sectionCompletenessScore: completenessScore,
    formattingScore,
    keywordCoverageScore,
    sectionChecks,
    formattingIssues,
    bulletStats: {
      totalBullets: bulletLines.length,
      actionVerbBullets
    },
    requiredKeywords,
    matchedKeywords,
    missingKeywords,
    recommendations: [
      ...formattingIssues,
      ...(missingKeywords.length ? [`If you genuinely possess these skills from the target role, add them to your skills or project descriptions: ${missingKeywords.join(', ')}.`] : [])
    ]
  };
}

export async function generateTailoredResumeDraft({ userId, profile, resume, job, useAI = false }) {
  const candidateFacts = {
    header: {
      fullName: profile.fullName || resume?.parsedData?.contact?.fullName || '',
      email: profile.email || resume?.parsedData?.contact?.email || '',
      phone: profile.phone || resume?.parsedData?.contact?.phone || '',
      location: profile.currentLocation || profile.preferredLocations || '',
      links: [profile.linkedinUrl, profile.githubUrl, profile.portfolioUrl, ...(resume?.parsedData?.contact?.links || [])].filter(Boolean)
    },
    education: profile.educationHistory?.length
      ? profile.educationHistory
      : (profile.college || profile.degree ? [{
          institution: profile.college,
          degree: profile.degree,
          branch: profile.branch,
          graduationYear: profile.graduationYear,
          score: profile.score
        }] : resume?.parsedData?.education || []),
    skills: [...new Set([
      ...splitList(profile.technicalSkills),
      ...splitList(profile.programmingLanguages),
      ...(resume?.parsedData?.skills || [])
    ])],
    projects: profile.structuredProjects?.length
      ? profile.structuredProjects
      : splitList(profile.projects).map((p) => ({ title: p, description: p, technologies: [] })),
    experience: profile.workHistory?.length ? profile.workHistory : (resume?.parsedData?.experience || []),
    certifications: profile.certifications?.length ? profile.certifications : (resume?.parsedData?.certifications || []),
    summary: profile.summary || resume?.parsedData?.summary || ''
  };

  const jdAnalysis = analyzeJobDescriptionDeterministic({
    title: job.title,
    location: job.location,
    description: job.description
  });
  const jdSkills = new Set([...jdAnalysis.requiredSkills, ...jdAnalysis.preferredSkills].map(normalizeText));

  // Deterministic prioritization: move job-matching skills & projects to the top without inventing anything
  const prioritizedSkills = [...candidateFacts.skills].sort((a, b) => {
    const aHit = jdSkills.has(normalizeText(a)) ? 1 : 0;
    const bHit = jdSkills.has(normalizeText(b)) ? 1 : 0;
    return bHit - aHit;
  });

  if (!useAI || !getAIConfigurationStatus().anyConfigured) {
    const matchedSkills = prioritizedSkills.filter((s) => jdSkills.has(normalizeText(s)));
    const summary = candidateFacts.summary ||
      `${profile.degree ? `${profile.degree} ` : ''}${profile.branch ? `(${profile.branch}) ` : ''}candidate targeting ${job.title}${matchedSkills.length ? ` with verified background in ${matchedSkills.slice(0, 5).join(', ')}` : ''}.`;
    return {
      content: {
        header: candidateFacts.header,
        summary,
        skills: prioritizedSkills,
        education: candidateFacts.education,
        projects: candidateFacts.projects,
        experience: candidateFacts.experience,
        certifications: candidateFacts.certifications
      },
      changesMade: [
        'Reordered verified skills to surface job-relevant capabilities first.',
        'Generated a role-aligned summary strictly from existing profile education and skills.'
      ],
      traceabilityNotes: [
        'Every skill, degree, project, and experience entry comes directly from your stored profile/resume.'
      ],
      usedAI: false
    };
  }

  const prompt = `Tailor a truthful resume draft for "${job.title}" at "${job.company}".
STRICT FACTUALITY RULE: Use ONLY facts present in candidateFacts below. Never add unverified skills, fake metrics, fake jobs, or fake degrees.

candidateFacts:
${JSON.stringify(candidateFacts)}

${wrapUntrustedInput('target_job_description', job.description, 8000)}

Return JSON:
{
  "summary": "2-3 sentence truthful summary tailored to target role",
  "skills": ["reordered subset/list ONLY from candidateFacts.skills"],
  "experienceBullets": [{"company": "...", "role": "...", "bullets": ["rewritten for clarity without inventing metrics"]}],
  "projects": [{"title": "...", "description": "...", "technologies": ["..."]}],
  "changesMade": ["description of factual reordering/phrasing changes"],
  "traceabilityNotes": ["each claim traced back to candidateFacts"]
}`;

  const aiRes = await generateStructuredJSON({
    userId,
    serviceName: 'resume_optimizer',
    promptVersion: 'v1',
    systemPrompt: 'You are a factual resume editor. Never fabricate skills, experience, certifications, or quantified metrics.',
    userPrompt: prompt,
    schema: tailoredDraftSchema,
    temperature: 0.2
  });

  // Enforce strict skill whitelist so AI cannot slip in unverified skills
  const allowedSkillSet = new Set(candidateFacts.skills.map(normalizeText));
  const safeSkills = aiRes.data.skills.filter((s) => allowedSkillSet.has(normalizeText(s)));

  return {
    content: {
      header: candidateFacts.header,
      summary: aiRes.data.summary,
      skills: safeSkills.length ? safeSkills : prioritizedSkills,
      education: candidateFacts.education,
      projects: aiRes.data.projects.length ? aiRes.data.projects : candidateFacts.projects,
      experience: aiRes.data.experienceBullets.length ? aiRes.data.experienceBullets : candidateFacts.experience,
      certifications: candidateFacts.certifications
    },
    changesMade: aiRes.data.changesMade,
    traceabilityNotes: aiRes.data.traceabilityNotes,
    usedAI: true
  };
}

export async function exportResumeToPdfBuffer(content) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4', pdfVersion: '1.4', compress: false });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const header = content.header || {};
    doc.fontSize(20).font('Helvetica-Bold').text(header.fullName || 'Candidate Resume');
    const contactLine = [header.email, header.phone, header.location].filter(Boolean).join('  |  ');
    if (contactLine) doc.fontSize(10).font('Helvetica').fillColor('#444444').text(contactLine);
    if (header.links?.length) doc.fontSize(9).text(header.links.join('  |  '));
    doc.moveDown(0.8);

    const addHeading = (title) => {
      doc.fillColor('#1f2433').fontSize(12).font('Helvetica-Bold').text(title.toUpperCase());
      doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#d5d8e2').stroke();
      doc.moveDown(0.4);
      doc.font('Helvetica').fontSize(10).fillColor('#222222');
    };

    if (content.summary) {
      addHeading('Professional Summary');
      doc.text(content.summary);
      doc.moveDown(0.6);
    }

    if (content.skills?.length) {
      addHeading('Skills');
      doc.text(content.skills.join(', '));
      doc.moveDown(0.6);
    }

    if (content.experience?.length) {
      addHeading('Experience');
      for (const exp of content.experience) {
        if (exp.raw) {
          doc.text(`• ${exp.raw}`);
        } else {
          doc.font('Helvetica-Bold').text(`${exp.role || ''} — ${exp.company || ''}`);
          doc.font('Helvetica');
          for (const b of (exp.bullets || exp.highlights || [])) {
            doc.text(`• ${b}`, { indent: 12 });
          }
        }
        doc.moveDown(0.3);
      }
      doc.moveDown(0.4);
    }

    if (content.projects?.length) {
      addHeading('Projects');
      for (const proj of content.projects) {
        doc.font('Helvetica-Bold').text(proj.title || 'Project');
        doc.font('Helvetica');
        if (proj.description && proj.description !== proj.title) doc.text(proj.description, { indent: 10 });
        if (proj.technologies?.length) doc.fontSize(9).fillColor('#555555').text(`Technologies: ${proj.technologies.join(', ')}`, { indent: 10 }).fillColor('#222222').fontSize(10);
        doc.moveDown(0.3);
      }
      doc.moveDown(0.4);
    }

    if (content.education?.length) {
      addHeading('Education');
      for (const edu of content.education) {
        if (edu.raw) {
          doc.text(`• ${edu.raw}`);
        } else {
          const line = [edu.degree, edu.branch, edu.institution, edu.graduationYear, edu.score].filter(Boolean).join(' · ');
          doc.text(`• ${line}`);
        }
      }
      doc.moveDown(0.5);
    }

    if (content.certifications?.length) {
      addHeading('Certifications');
      for (const cert of content.certifications) {
        doc.text(`• ${cert}`);
      }
    }

    doc.end();
  });
}

export async function exportResumeToDocxBuffer(content) {
  const header = content.header || {};
  const children = [
    new Paragraph({
      text: header.fullName || 'Candidate Resume',
      heading: HeadingLevel.TITLE
    })
  ];

  const contactLine = [header.email, header.phone, header.location].filter(Boolean).join(' | ');
  if (contactLine) {
    children.push(new Paragraph({ children: [new TextRun({ text: contactLine, size: 20 })] }));
  }

  const addSection = (title) => {
    children.push(new Paragraph({ text: title, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }));
  };

  if (content.summary) {
    addSection('Professional Summary');
    children.push(new Paragraph({ text: content.summary }));
  }
  if (content.skills?.length) {
    addSection('Skills');
    children.push(new Paragraph({ text: content.skills.join(', ') }));
  }
  if (content.experience?.length) {
    addSection('Experience');
    for (const exp of content.experience) {
      if (exp.raw) {
        children.push(new Paragraph({ text: `• ${exp.raw}` }));
      } else {
        children.push(new Paragraph({ children: [new TextRun({ text: `${exp.role || ''} — ${exp.company || ''}`, bold: true })] }));
        for (const b of (exp.bullets || exp.highlights || [])) {
          children.push(new Paragraph({ text: `• ${b}` }));
        }
      }
    }
  }
  if (content.projects?.length) {
    addSection('Projects');
    for (const proj of content.projects) {
      children.push(new Paragraph({ children: [new TextRun({ text: proj.title || 'Project', bold: true })] }));
      if (proj.description && proj.description !== proj.title) children.push(new Paragraph({ text: proj.description }));
    }
  }
  if (content.education?.length) {
    addSection('Education');
    for (const edu of content.education) {
      children.push(new Paragraph({ text: edu.raw ? `• ${edu.raw}` : `• ${[edu.degree, edu.branch, edu.institution, edu.graduationYear, edu.score].filter(Boolean).join(' · ')}` }));
    }
  }
  if (content.certifications?.length) {
    addSection('Certifications');
    for (const cert of content.certifications) {
      children.push(new Paragraph({ text: `• ${cert}` }));
    }
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBuffer(doc);
}
