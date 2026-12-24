# NextStep — LinkedIn Fresher Job Assistant

A LinkedIn-only job search companion for freshers. It analyzes job descriptions supplied by the user, explains a transparent profile match, prepares optional AI-assisted application materials, and always leaves review and submission to the user. It does not scrape LinkedIn, log in to LinkedIn, collect LinkedIn credentials or cookies, or submit applications.

## Architecture

- **React + Vite client** — responsive dashboard, profile editor, job search, match details, confirmation dialog, tracker, and settings.
- **Express REST API** — registration/login, profile and resume, job analysis, matching, application preparation, status changes, and dashboard analytics.
- **MongoDB + Mongoose** — private user/profile documents, PDF resume data, and per-user job/search history.
- **AI provider** — optional OpenAI chat completions API for grounded cover letters, recruiter messages, application answers, and resume suggestions. Explainable match scoring and resume skill extraction work locally without an AI API key.
- **Application flow** — a confirmation opens only the original LinkedIn URL. An application is recorded as submitted only after the user separately confirms manual submission.

## Folder structure

```text
.
├── client/
│   ├── index.html
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       └── styles.css
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       └── index.js
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Requirements and installation

- Node.js 20.19 or newer and npm
- MongoDB Community Server running locally, or a MongoDB Atlas connection string
- Optional: an OpenAI API key for generated application materials

From the project root in PowerShell:

```powershell
npm install
Copy-Item server\.env.example server\.env
```

Edit `server\.env` and replace `JWT_SECRET` with a long, private random value. Keep `.env` out of version control. `OPENAI_API_KEY` is optional; without it, profile management, job matching, tracking, and the dashboard still work, while AI-generated preparation returns an explicit setup message.

Generate a private JWT secret in PowerShell:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

## MongoDB setup

### Local MongoDB

Install MongoDB Community Server for Windows and start its MongoDB Server service. The default URI in `server/.env.example` connects to:

```text
mongodb://127.0.0.1:27017/linkedin_fresher_assistant
```

MongoDB creates the database and collections when the first account/job is saved.

### MongoDB Atlas

Create an Atlas cluster, create a database user, permit your development IP in Network Access, and copy the Node.js connection URI into `MONGODB_URI` in `server/.env`. Do not put database credentials in frontend code or commit `.env`.

## Backend setup

The API uses Express, Mongoose, JWT-backed HTTP-only cookies, bcrypt password hashing, Multer memory uploads, and PDF text extraction. Start both applications in development mode from the root:

```powershell
npm run dev
```

Or start the API only:

```powershell
npm run dev --workspace server
```

The API listens on `http://localhost:4000`; check `http://localhost:4000/api/health`.

## Frontend setup

Vite serves the client at `http://localhost:5173` and proxies `/api` requests to Express:

```powershell
npm run dev --workspace client
```

For a production client build:

```powershell
npm run build
npm start
```

Deploy the frontend and API behind HTTPS on the same site (or configure `CLIENT_ORIGIN` to the exact frontend origin). Use a managed MongoDB service for production, set `NODE_ENV=production`, and configure a private `JWT_SECRET`.

## User flow

1. Register/sign in, then complete your profile and optionally upload a PDF resume (maximum 5 MB).
2. Paste a LinkedIn job description and optionally its original `linkedin.com/jobs/...` URL. No listing is fetched or scraped.
3. Review the skills, education, graduation year, experience checks, score, and any unclear requirements.
4. Optionally prepare application materials after setting `OPENAI_API_KEY`. Before each request, explicitly consent to send the job description and selected profile/resume details to the configured OpenAI API. Review and correct AI output before using it.
5. Use **Review & open LinkedIn** to see the confirmation dialog. Confirming only opens the original LinkedIn page; it does not submit the application.
6. After you submit manually on LinkedIn, open the job details and select **I submitted manually** to update the tracker.

## Notes

- Profile form values and PDF are private to the signed-in account. PDF uploads are memory-buffered, size-limited, parsed, and stored in MongoDB.
- Match scores are heuristic guidance based on the supplied description and profile, not a guarantee of eligibility or hiring outcomes.
- The tracker search filters the user's saved descriptions by title, location, skills, or salary text, with status, match-score, and experience filters. It does not fetch LinkedIn listings; users supply links/descriptions because this project does not assume access to a permitted LinkedIn jobs API.
- This starter uses an optional OpenAI-compatible API for preparation, not resume/job submissions. Never add LinkedIn passwords, browser cookies, session tokens, scraping, CAPTCHA bypass, or auto-submit automation.
