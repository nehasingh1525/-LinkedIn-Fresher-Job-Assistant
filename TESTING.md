# Testing Guide

NextStep includes automated unit, backend API integration (against real MongoDB), and React frontend tests.

## Running All Tests
```powershell
npm test
```

## Workspace Commands
- **Backend tests**: `npm test --workspace server`
  - `server/tests/services.test.js`: Deterministic job matching, eligibility separation, JS coding sandbox (`node:vm`), resume parser, and ATS analysis.
  - `server/tests/api.test.js`: Full Express + Supertest + real MongoDB integration suite covering auth, CSRF, DOCX/PDF upload & export, job discovery & duplicate prevention, application consent & manual submit enforcement, mock interviews, roadmaps, analytics, and admin RBAC.
- **Frontend tests**: `npm test --workspace client`
  - `client/tests/App.test.jsx`: Auth flows, role-based navigation visibility, charts, and badge rendering.
- **Production build verification**: `npm run build`
