# Database Schema (MongoDB + Mongoose)

All user-owned collections index `userId` (or `owner`) and enforce ownership checks in route handlers.

| Collection | Purpose | Key Indexes / Constraints |
|---|---|---|
| `users` | Auth credentials, role (`candidate` \| `admin`), verification/reset hashes, session records, matching weights, notification preferences | `email` unique |
| `candidateprofiles` | Candidate type, education history, skills, certifications, structured projects, work history, role/location/salary preferences | `userId` unique |
| `resumes` | Uploaded PDF/DOCX binary (`select: false`), extracted text, parsed JSON, ATS report, primary flag | `userId + createdAt` |
| `resumeversions` | Versioned resume drafts linked to target job, edits, changes summary, traceability notes, ATS score | `resumeId + versionNumber` |
| `jobsources` | Registered job feed adapters (`remotive`, `arbeitnow`, `greenhouse`, `lever`, `adzuna`, `manual_linkedin`), sync telemetry | `slug` unique |
| `jobs` | Discovered (`visibility: 'discovered'`) and private user-analyzed jobs, extracted skills, work mode, employment type, salary, graduation years | `owner + fingerprint` unique; text index |
| `jobmatches` | 8-dimension breakdown, normalized weights, `eligibilityStatus`, matched/missing/transferable skills, semantic summary | `userId + jobId` unique |
| `savedjobs` | Per-user `isSaved`, `isBookmarked`, `lastViewedAt`, `notes` | `userId + jobId` unique |
| `applications` | Pipeline status, guided `workflowStep`, attached `resumeVersionId`, tone, 12 generated texts, recruiter & interview/follow-up dates | `userId + jobId` unique |
| `applicationhistories` | Immutable status transition log (`fromStatus`, `toStatus`, `note`, timestamp) | `applicationId + createdAt` |
| `interviews` | Interview configuration (role, company, type, difficulty, dynamic categories, duration, mode) | `userId` |
| `interviewsessions` | Active/completed session state and overall score | `interviewId`, `userId` |
| `interviewquestions` | Ordered questions and optional JS coding `starterCode` + `testCases` | `sessionId + orderIndex` |
| `interviewanswers` | Candidate text/code submissions, sandbox test results, 7-criterion evaluation | `sessionId + questionId` unique |
| `interviewreports` | Aggregated topic-wise performance, strengths, weak areas, practice recommendations | `sessionId` unique |
| `skills` | Curated skill taxonomy and verified documentation references | `slug` unique |
| `learningroadmaps` | Target role/job, existing/missing/weak skills, daily goal, completion % | `userId` |
| `learningmilestones` | Weekly milestones, checkable `dailyTasks`, practice questions, project ideas, verified links | `roadmapId + weekNumber` |
| `learningprogresses` | Logged study hours, topics covered, assessment scores | `userId`, `roadmapId` |
| `notifications` | In-app alerts and read/unread state + email delivery flag | `userId + createdAt`, `isRead` |
| `reminders` | Scheduled follow-up, interview, and learning reminders | `userId`, `dueAt`, `status` |
| `aiusages` | Provider, model, service name, prompt version, token counts, estimated USD cost, latency, error status | `userId`, `provider`, `createdAt` |
| `auditlogs` | Security & admin audit trail with sensitive fields redacted | `actorUserId`, `action`, `createdAt` |
