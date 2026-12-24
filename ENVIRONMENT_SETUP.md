# Environment Setup Guide

Copy `server/.env.example` to `server/.env` and configure values as needed. Never commit `.env` files to version control.

## Required Variables

| Variable | Description | Example |
|---|---|---|
| `PORT` | Backend HTTP port | `4000` |
| `MONGODB_URI` | MongoDB connection URI | `mongodb://127.0.0.1:27017/linkedin_fresher_assistant` |
| `JWT_SECRET` | Private signing secret (>= 32 chars) | Generate via CSPRNG |
| `CLIENT_ORIGIN` | Allowed SPA origin for CORS/CSRF | `http://localhost:5173` |
| `APP_BASE_URL` | Public URL used in email links | `http://localhost:5173` |

## Optional AI Provider Credentials (Server-Side Only)

| Variable | Purpose |
|---|---|
| `AI_PRIMARY_PROVIDER` | `openai`, `gemini`, `groq`, or `openai_compatible` |
| `AI_FALLBACK_PROVIDERS` | Comma-separated fallback providers |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | OpenAI integration |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Gemini integration |
| `GROQ_API_KEY`, `GROQ_MODEL` | Groq integration |
| `AI_COMPAT_API_KEY`, `AI_COMPAT_BASE_URL`, `AI_COMPAT_MODEL` | Custom OpenAI-compatible endpoint |

## Optional Job Feed & Email Credentials

| Variable | Purpose |
|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY` | Licensed Adzuna Job Search API |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Outbound email verification, password reset, and reminders |
| `ADMIN_EMAIL` | Optional email automatically granted `admin` role upon registration |
