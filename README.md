# NextStep — AI Career Assistant Platform

**NextStep** is a full-stack, production-grade AI Career Assistant platform built for freshers, students, recent graduates, and job seekers. It combines authorized job discovery, an explainable 8-factor job matching engine, PDF/DOCX resume intelligence and tailoring, a guided application workflow, dynamic AI mock interviews with sandboxed coding evaluation, personalized learning roadmaps, real-time career analytics, notifications, and a role-based admin console.

> **Ethical Automation & Truthfulness Guarantee**
> - NextStep **never** scrapes LinkedIn, collects LinkedIn passwords/cookies, or bypasses platform restrictions.
> - NextStep **never** auto-submits job applications—final review and submission always require explicit user action and confirmation.
> - NextStep **never** fabricates candidate skills, work history, certifications, or quantified metrics in generated resumes or application materials.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, React Router v7, Lucide Icons, custom responsive CSS & SVG charts |
| **Backend** | Node.js (ESM), Express 4, Zod validation, Multer (memory storage), Helmet, Express Rate Limit |
| **Database** | MongoDB & Mongoose 9 (23 domain models with ownership checks & indexing) |
| **Document Processing** | `pdf-parse`, `mammoth` (DOCX input), `pdfkit` (PDF export), `docx` (DOCX export) |
| **AI Providers** | Centralized multi-provider abstraction supporting OpenAI, Google Gemini, Groq, and OpenAI-compatible APIs |
| **Email & Auth** | `bcryptjs`, `jsonwebtoken` (HTTP-only cookies + CSRF double-submit token), `nodemailer` |
| **Testing** | Vitest, Supertest, React Testing Library, JSDOM, isolated local `mongod` test harness |

---

## Project Structure

```text
.
├── client/                              # React + Vite SPA workspace
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js                   # Dev proxy (/api -> http://localhost:4000)
│   ├── vitest.config.js
│   ├── src/
│   │   ├── main.jsx                     # React root mount
│   │   ├── App.jsx                      # Client routes & role-guarded route wrapper
│   │   ├── styles.css                   # Responsive SaaS design system
│   │   ├── api/
│   │   │   └── client.js                # Cookie + X-CSRF-Token fetch client
│   │   ├── context/
│   │   │   └── AuthContext.jsx          # Auth session, role & unread notification state
│   │   ├── components/
│   │   │   ├── AppShell.jsx             # Sidebar navigation, topbar, separate Admin link
│   │   │   ├── Charts.jsx               # SVG TrendLineChart & BarChart components
│   │   │   └── UI.jsx                   # PageHeader, StatCard, Badges, ConsentDialog, ToastStack
│   │   └── pages/
│   │       ├── AuthPage.jsx             # Login, Register, Forgot/Reset Password, Email Verify
│   │       ├── OverviewPage.jsx         # Career overview & ranked job recommendations
│   │       ├── DiscoverJobsPage.jsx     # Multi-filter search, LinkedIn JD analyzer, feeds, recent views
│   │       ├── JobMatchPage.jsx         # 8-factor match breakdown & mandatory eligibility view
│   │       ├── ApplicationsPage.jsx     # Kanban/Table tracker, 7-step workflow, 12-format AI kit
│   │       ├── ResumeStudioPage.jsx     # Multi-resume PDF/DOCX studio, ATS check, versioning & export
│   │       ├── InterviewPage.jsx        # Mock interviews, Web Speech dictation, JS coding sandbox & reports
│   │       ├── RoadmapPage.jsx          # Skill gap analysis, weekly milestones & study hour logs
│   │       ├── AnalyticsPage.jsx        # Date-filtered funnel, trends, skill demand & source charts
│   │       ├── NotificationsPage.jsx    # In-app feed & scheduled follow-up/interview reminders
│   │       ├── ProfileSettingsPage.jsx  # Candidate profile, configurable weights, sessions & prefs
│   │       └── AdminPage.jsx            # Admin console (users, job sources, AI usage, audit logs)
│   └── tests/
│       ├── setup.js
│       └── App.test.jsx                 # Frontend component & navigation tests
│
├── server/                              # Express + Mongoose REST API workspace
│   ├── .env.example                     # Environment variable template
│   ├── package.json
│   ├── vitest.config.js
│   ├── src/
│   │   ├── index.js                     # Server bootstrap & default job source seeding
│   │   ├── app.js                       # Express app factory (security middleware + routers)
│   │   ├── config/
│   │   │   ├── db.js                    # MongoDB connection management
│   │   │   └── env.js                   # Explicit server/.env loading & Zod schema validation
│   │   ├── middleware/
│   │   │   ├── auth.js                  # JWT HTTP-only session auth, revocation & RBAC
│   │   │   ├── csrf.js                  # Origin/Referer + double-submit CSRF protection
│   │   │   ├── rateLimit.js             # Tiered API, auth & AI rate limiters
│   │   │   ├── validate.js              # Zod request body validator
│   │   │   ├── audit.js                 # Redacted security & admin audit logger
│   │   │   └── errorHandler.js          # Safe centralized error serializer
│   │   ├── models/                      # 23 Mongoose schemas + barrel export (index.js)
│   │   │   ├── User.js
│   │   │   ├── CandidateProfile.js
│   │   │   ├── Resume.js
│   │   │   ├── ResumeVersion.js
│   │   │   ├── Job.js
│   │   │   ├── JobSource.js
│   │   │   ├── JobMatch.js
│   │   │   ├── SavedJob.js
│   │   │   ├── Application.js
│   │   │   ├── ApplicationHistory.js
│   │   │   ├── Interview.js
│   │   │   ├── InterviewSession.js
│   │   │   ├── InterviewQuestion.js
│   │   │   ├── InterviewAnswer.js
│   │   │   ├── InterviewReport.js
│   │   │   ├── Skill.js
│   │   │   ├── LearningRoadmap.js
│   │   │   ├── LearningMilestone.js
│   │   │   ├── LearningProgress.js
│   │   │   ├── Notification.js
│   │   │   ├── Reminder.js
│   │   │   ├── AIUsage.js
│   │   │   └── AuditLog.js
│   │   ├── services/
│   │   │   ├── profileService.js
│   │   │   ├── emailService.js
│   │   │   ├── notificationService.js
│   │   │   ├── jobs/
│   │   │   │   └── jobDiscoveryService.js
│   │   │   └── ai/
│   │   │       ├── aiProvider.js
│   │   │       ├── jobDescriptionAnalyzer.js
│   │   │       ├── jobMatchingService.js
│   │   │       ├── resumeIntelligenceService.js
│   │   │       ├── applicationAssistantService.js
│   │   │       ├── interviewService.js
│   │   │       └── roadmapService.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── profileRoutes.js
│   │   │   ├── jobRoutes.js
│   │   │   ├── resumeRoutes.js
│   │   │   ├── applicationRoutes.js
│   │   │   ├── interviewRoutes.js
│   │   │   ├── roadmapRoutes.js
│   │   │   ├── analyticsRoutes.js
│   │   │   ├── notificationRoutes.js
│   │   │   └── adminRoutes.js
│   │   └── utils/
│   │       ├── crypto.js                # SHA-256, tokens, filename sanitization, log redaction
│   │       ├── pagination.js            # Paginated query & metadata helpers
│   │       └── skills.js                # Curated skill catalog, aliases & verified doc URLs
│   └── tests/
│       ├── helpers/testDb.js            # Ephemeral local mongod runner for API tests
│       ├── services.test.js             # Deterministic intelligence & sandbox unit tests
│       └── api.test.js                  # End-to-end REST API integration tests
│
├── package.json                         # npm workspaces root scripts (dev, build, start, test)
├── .gitignore
├── PROJECT_ARCHITECTURE.md
├── API_DOCUMENTATION.md
├── DATABASE_SCHEMA.md
├── AI_ARCHITECTURE.md
├── SECURITY.md
├── ENVIRONMENT_SETUP.md
├── DEPLOYMENT.md
├── TESTING.md
└── PROJECT_PROGRESS.md
```

---

## Core Modules & Features

### 1. Job Discovery Engine (`/discover`)
- Search and filter by **title, company, skills, location, work mode (`remote` / `hybrid` / `onsite`), employment type (`full-time` / `internship` / `contract`), fresher/entry-level flag, graduation year, posting date, salary, and job source**.
- Pluggable provider adapter architecture in `jobDiscoveryService.js` supporting **Remotive**, **Arbeitnow**, **Greenhouse** public boards, **Lever** public boards, licensed **Adzuna** APIs, and **user-submitted LinkedIn job URLs/descriptions**.
- Automatic SHA-256 fingerprint **duplicate detection**, **save & bookmark** toggles, **recently viewed** tracking, expired listing flags, and **personalized job recommendations** with clear reasons.

### 2. Explainable Job Matching Engine (`/matches`, `/matches/:jobId`)
- Configurable **8-parameter weighted scoring** (defaults: Technical Skills `30%`, Education `15%`, Experience `15%`, Projects `15%`, Role Relevance `10%`, Location `5%`, Graduation Year `5%`, Resume Relevance `5%`), automatically normalized across available profile/job fields.
- Separates **Mandatory Eligibility** (`Eligible`, `Potentially Eligible`, `Not Eligible`, `Insufficient Information`) so high skill overlap never masks degree, graduation-year, or experience disqualifications.
- Displays matched, missing, and transferable skills, strengths, weaknesses, improvement suggestions, verified learning links, and optional consented semantic AI analysis.

### 3. AI Resume Studio (`/resumes`)
- Multi-resume upload (**PDF** and **DOCX**, max 5 MB) with **magic-byte signature verification** (`%PDF` / `PK`), text extraction (`pdf-parse` / `mammoth`), and manual editing.
- **ATS & Completeness Analyzer**: Evaluates section completeness, bullet/action-verb formatting, and job-specific keyword coverage (explicitly noting it is a NextStep completeness analysis, not an external ATS vendor score).
- **Factually Grounded Resume Builder**: Tailors summary and skill ordering to a target job while strictly whitelisting verified candidate skills, storing **version history** (`ResumeVersion`), and exporting clean **PDF** and **DOCX** files.

### 4. Application Assistant & Tracker (`/applications`)
- **10 application statuses** (`Saved`, `Preparing`, `Ready to Apply`, `Applied`, `Assessment`, `Interview Scheduled`, `Interview Completed`, `Offer Received`, `Rejected`, `Withdrawn`) across **Table** and **Kanban** views.
- Guided **7-step workflow** (`Job Selected` → `Match Analyzed` → `Resume Optimized` → `Cover Letter` → `Application Answers` → `User Review` → `Manual Submit`).
- Generates cover letters, LinkedIn recruiter messages, connection requests, HR emails, referral requests, screening Q&A, and tailored interview pitches across **4 tones** (`Professional`, `Friendly`, `Concise`, `Formal`)—only after explicit user consent.
- Enforces `submissionConfirmed: true` before marking any application as `Applied`, tracks immutable status history, recruiter contacts, and follow-up/interview reminders.

### 5. AI Interview Intelligence (`/interview`)
- Dynamically selects relevant interview categories (Technical, DSA, JavaScript, React, Node.js, Python, Java, SQL & DBMS, OS, Networks, System Design, Project-based, Behavioral, HR) based on the job and candidate profile.
- Configurable duration, difficulty (`fresher`, `easy`, `medium`, `hard`), text mode, and browser Web Speech dictation where supported.
- **Executable JavaScript Coding Sandbox** (`node:vm` with timeout) for DSA coding prompts plus **7-criterion evaluation**, adaptive follow-up questions, and persistent `InterviewReport` score history.

### 6. Career Learning Roadmap (`/roadmap`) & Analytics (`/analytics`)
- **Roadmaps**: Compares candidate skills vs. target job/role requirements, generates weekly milestones with interactive daily checklists, practice questions, project ideas, verified official documentation links, and study-hour logs.
- **Analytics**: Date-filtered (`7` / `30` / `90` / `365` days) KPIs, application funnel, status distribution, weekly trends, interview score progression, top demanded skills, job source breakdown, and baseline-to-tailored ATS delta computed strictly from stored database records.

### 7. Notifications (`/notifications`) & Admin Console (`/admin`)
- In-app notifications, scheduled follow-up/interview/learning reminders, and optional SMTP email delivery.
- Separate role-gated **Admin Console** (`role === 'admin'`) with system health, AI provider token/cost monitoring (`AIUsage`), job source management, user activation/suspension controls (without exposing candidate resumes or private messages), and `AuditLog` inspection.

---

## Prerequisites & Local Setup

### Prerequisites
- **Node.js** `20.19+` and **npm**
- **MongoDB Community Server** (`7.x` / `8.x`) running locally on `127.0.0.1:27017`, or a MongoDB Atlas URI
- **Optional**: API keys for OpenAI, Gemini, Groq, Adzuna, or SMTP

### 1. Install Dependencies
From the repository root:
```powershell
npm install
```

### 2. Configure Environment Variables
Copy the template to `server/.env`:
```powershell
Copy-Item server\.env.example server\.env
```
Edit `server/.env` and set a private `JWT_SECRET` (minimum 32 characters). Generate one in PowerShell:
```powershell
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

> **Note**: Without AI, Adzuna, or SMTP keys, authentication, profile management, job discovery (Remotive/Arbeitnow/manual LinkedIn), explainable job matching, ATS checks, resume tailoring/export, application tracking, roadmaps, analytics, and curated/sandboxed mock interviews all work locally. AI generation endpoints explicitly report what provider credential is needed when unconfigured.

### 3. Start MongoDB & Run in Development
Ensure your MongoDB Server service is running, then from the repository root:
```powershell
npm run dev
```
- **Frontend SPA**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000` (health check: `http://localhost:4000/api/health`)

---

## Available Scripts

| Command (from root) | Description |
|---|---|
| `npm run dev` | Starts both `server` (`node --watch src/index.js`) and `client` (`vite --host 0.0.0.0`) concurrently |
| `npm run build` | Builds the production Vite bundle into `client/dist/` |
| `npm start` | Starts the Express backend (`node server/src/index.js`) |
| `npm test` | Runs backend Vitest suite (`server/tests/*.test.js`) followed by frontend Vitest suite (`client/tests/*.test.jsx`) |
| `npm test --workspace server` | Runs backend unit & MongoDB integration tests only |
| `npm test --workspace client` | Runs frontend React Testing Library tests only |

---

## Additional Documentation

- [PROJECT_ARCHITECTURE.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/PROJECT_ARCHITECTURE.md) — Layered system and module design
- [API_DOCUMENTATION.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/API_DOCUMENTATION.md) — Complete REST endpoint reference
- [DATABASE_SCHEMA.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/DATABASE_SCHEMA.md) — All 23 MongoDB collections & indexes
- [AI_ARCHITECTURE.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/AI_ARCHITECTURE.md) — Multi-provider AI layer, Zod validation & prompt safety
- [SECURITY.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/SECURITY.md) — Auth, CSRF, rate limiting, file validation & RBAC controls
- [ENVIRONMENT_SETUP.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/ENVIRONMENT_SETUP.md) — All environment variables explained
- [DEPLOYMENT.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/DEPLOYMENT.md) — Production build and reverse-proxy deployment guide
- [TESTING.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/TESTING.md) — Automated test coverage and commands
- [PROJECT_PROGRESS.md](file:///C:/Users/rahul/Downloads/-LinkedIn-Fresher-Job-Assistant-main/-LinkedIn-Fresher-Job-Assistant-main/PROJECT_PROGRESS.md) — Phase-by-phase implementation status
