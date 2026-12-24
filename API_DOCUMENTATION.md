# API Documentation

All authenticated routes require the `session` HTTP-only cookie issued on `/api/auth/register` or `/api/auth/login`. State-changing requests validate `Origin`/`Referer` and `X-CSRF-Token`.

## Health
- `GET /api/health` — Returns DB connectivity, configured AI providers (without keys), and SMTP email status.

## Authentication & Account (`/api/auth`)
- `POST /api/auth/register` — `{ email, password, fullName }`
- `POST /api/auth/login` — `{ email, password }`
- `POST /api/auth/logout` — Clears session & CSRF cookies.
- `GET /api/auth/me` — Returns current user, role, matching weights, notification preferences, and profile.
- `POST /api/auth/request-verification` — Generates verification token (emails if SMTP configured).
- `POST /api/auth/verify-email` — `{ token }`
- `POST /api/auth/forgot-password` — `{ email }`
- `POST /api/auth/reset-password` — `{ token, password }`
- `GET /api/auth/sessions` / `DELETE /api/auth/sessions/:tokenId` — Active session inspection & revocation.
- `PUT /api/auth/matching-weights` — Updates the 8 configurable job match weights.
- `PUT /api/auth/notification-preferences` — Updates in-app & email channel preferences.

## Profile (`/api/profile`)
- `GET /api/profile` — Returns synced `CandidateProfile`.
- `PUT /api/profile` — Updates personal, education, skills, projects, work history, and preferences.
- `POST /api/profile/resume` / `GET /api/profile/resume` — Backward-compatible primary resume upload and inline preview.

## Jobs & Matching (`/api/jobs`)
- `GET /api/jobs` — User's private/analyzed jobs.
- `GET /api/jobs/discover` — Paginated discovery with `q`, `title`, `company`, `skill`, `location`, `workMode`, `employmentType`, `fresherOnly`, `graduationYear`, `source`, `postedWithinDays`, `minSalary`, `savedOnly`, `bookmarkedOnly`, `sort`.
- `GET /api/jobs/recommendations` — Personalized ranked job list with explanation reasons.
- `GET /api/jobs/recent-views` — Recently opened job records.
- `GET /api/jobs/sources` / `POST /api/jobs/sources/:id/sync` — List/sync authorized feeds.
- `POST /api/jobs/analyze` — Analyze pasted job description (and optional `https://www.linkedin.com/jobs/...` URL) with duplicate detection.
- `GET /api/jobs/:id` — Job details, saved state, match analysis, and application state.
- `POST /api/jobs/:id/match` — Run/refresh 8-dimension match & eligibility analysis (`useSemanticAI`, `aiDataConsent`).
- `POST /api/jobs/:id/save` — Toggle `isSaved`, `isBookmarked`, `notes`.
- `PATCH /api/jobs/:id/expired` — Flag/unflag expired listing.
- `POST /api/jobs/:id/prepare` — Generate application kit (requires `aiDataConsent: true`).

## Resumes (`/api/resumes`)
- `GET /api/resumes` — List user's uploaded resumes.
- `POST /api/resumes/upload` — Multipart PDF/DOCX upload (`resume` field, <= 5 MB).
- `GET /api/resumes/:id` / `DELETE /api/resumes/:id` / `GET /api/resumes/:id/download`
- `PATCH /api/resumes/:id/parsed` — Manual edits to parsed resume data or primary flag.
- `POST /api/resumes/:id/ats` — Run ATS completeness & keyword check (`{ jobId? }`).
- `POST /api/resumes/:id/tailor` — Create a factually grounded tailored `ResumeVersion` (`{ jobId, useAI, aiDataConsent }`).
- `PUT /api/resumes/versions/:versionId` — Edit draft content.
- `GET /api/resumes/versions/:versionId/export?format=pdf|docx` — Export PDF or DOCX.

## Applications (`/api/applications`)
- `GET /api/applications` — Paginated list with `status` and `q` filters.
- `POST /api/applications` — Create application record for a `jobId`.
- `GET /api/applications/:id` / `PUT /api/applications/:id` — Details, timeline history, notes, recruiter, dates, reminders.
- `PATCH /api/applications/:id/status` — Status update (`submissionConfirmed: true` required for `Applied`).
- `POST /api/applications/:id/generate` — Generate 12-format tailored kit in selected `tone` (`aiDataConsent: true` required).

## Interviews (`/api/interviews`)
- `GET /api/interviews` — List interviews, sessions, and reports.
- `POST /api/interviews/sessions` — Create dynamic interview session and question set.
- `GET /api/interviews/sessions/:sessionId` — Load session state, questions, answers, and report.
- `POST /api/interviews/sessions/:sessionId/answer` — Submit text/code answer, run JS sandbox tests, score, and generate follow-up.
- `POST /api/interviews/sessions/:sessionId/complete` — Finalize session and build `InterviewReport`.

## Learning Roadmaps (`/api/roadmaps`)
- `GET /api/roadmaps` — List user roadmaps, milestones, and progress logs.
- `POST /api/roadmaps/skill-gap` — Compute skill gap against target role/job.
- `POST /api/roadmaps` — Generate weekly roadmap with verified doc links.
- `PATCH /api/roadmaps/milestones/:milestoneId/tasks/:taskId` — Toggle task & recalculate completion %.
- `POST /api/roadmaps/:roadmapId/progress` — Log learning hours & notes.

## Analytics, Notifications & Admin
- `GET /api/dashboard` & `GET /api/analytics/overview?days=90`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, `POST /api/notifications/reminders`, `PATCH /api/notifications/reminders/:id`
- `GET /api/admin/overview`, `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `POST /api/admin/sources`, `PATCH /api/admin/sources/:id`, `POST /api/admin/sources/:id/sync`, `GET /api/admin/audit-logs`
