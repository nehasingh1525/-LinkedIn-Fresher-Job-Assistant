# Project Architecture

NextStep follows a layered monorepo architecture split into `server/` (Express + Mongoose REST API) and `client/` (React + Vite SPA).

## Backend Architecture (`server/src/`)

- `config/`: Environment Zod schema validation (`env.js`) and MongoDB connection lifecycle (`db.js`).
- `models/`: 23 Mongoose schemas covering users, candidate profiles, resumes, resume versions, jobs, job sources, matches, saved jobs, applications, histories, interviews, roadmaps, notifications, reminders, AI usage, and audit logs.
- `middleware/`: JWT HTTP-only session authentication & RBAC (`auth.js`), CSRF Origin/token defense (`csrf.js`), tiered rate limiting (`rateLimit.js`), Zod payload validation (`validate.js`), audit logging (`audit.js`), and safe error serialization (`errorHandler.js`).
- `services/`:
  - `ai/aiProvider.js`: Centralized multi-provider LLM client (OpenAI, Gemini, Groq, OpenAI-compatible) with timeouts, retries, Zod validation, fallback, prompt-injection delimiters, and `AIUsage` telemetry.
  - `ai/jobDescriptionAnalyzer.js`, `jobMatchingService.js`, `resumeIntelligenceService.js`, `applicationAssistantService.js`, `interviewService.js`, `roadmapService.js`.
  - `jobs/jobDiscoveryService.js`: Pluggable provider adapter interface (`remotive`, `arbeitnow`, `greenhouse`, `lever`, `adzuna`, `manual_linkedin`), SHA-256 deduplication, and explainable recommendations.
  - `profileService.js`, `notificationService.js`, `emailService.js`.
- `routes/`: Thin modular Express routers delegating business logic to services.
- `app.js` & `index.js`: Express app factory separated from process bootstrap for supertest integration testing.

## Frontend Architecture (`client/src/`)

- `api/client.js`: Centralized `fetch` wrapper with cookie credentials and automatic `X-CSRF-Token` header attachment.
- `context/AuthContext.jsx`: Session state, role awareness, and unread notification badge state.
- `components/`: `AppShell.jsx` (responsive navigation + separate admin console link), `UI.jsx` (skeletons, badges, consent dialogs, toast alerts), `Charts.jsx` (SVG trend lines and bar charts).
- `pages/`: Dedicated views for `Overview`, `DiscoverJobs`, `JobMatch`, `Applications`, `ResumeStudio`, `Interview`, `Roadmap`, `Analytics`, `Notifications`, `ProfileSettings`, `Admin`, and `Auth`.
