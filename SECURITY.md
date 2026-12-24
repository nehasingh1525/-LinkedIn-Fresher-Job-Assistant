# Security & Production Hardening

## Implemented Controls

1. **Authentication & Password Storage**: `bcryptjs` with cost factor 12. Passwords require >= 10 characters. Password resets revoke all active sessions.
2. **HTTP-Only JWT Cookies & Session Management**: `session` cookie is `httpOnly`, `sameSite: 'lax'`, and `secure` in production. Active session IDs are tracked on `User.sessions` and can be listed/revoked individually.
3. **CSRF Defense**: `csrfProtection` validates `Origin`/`Referer` against `CLIENT_ORIGIN` and verifies the double-submit `X-CSRF-Token` header against `nextstep_csrf` on state-changing requests.
4. **Rate Limiting**: Tiered `express-rate-limit` limiters on general `/api`, `/api/auth`, and AI-consuming endpoints.
5. **Security Headers & CORS**: `helmet` headers and strict `CLIENT_ORIGIN` CORS allowlist with `credentials: true`.
6. **File Upload Hardening**: Multer memory storage capped at 5 MB, extension + MIME check, plus magic-byte signature validation (`%PDF` for PDF, `PK` ZIP header for DOCX). Downloads include `X-Content-Type-Options: nosniff` and sanitized filenames.
7. **Input Validation & Prompt Injection Defense**: Zod schemas validate request payloads. Untrusted text (job descriptions, resumes, answers) is wrapped in `<untrusted_*>` delimiters before LLM calls.
8. **RBAC & Privacy Isolation**: `requireAdmin` gates `/api/admin/*`; admin user listing excludes `passwordHash`, `profile`, resumes, and private messages.
9. **Audit Logging**: Security events and admin actions write to `AuditLog` with sensitive fields automatically redacted.
10. **No LinkedIn Automation**: Never collects LinkedIn passwords/cookies, never scrapes LinkedIn, and never auto-submits applications.
