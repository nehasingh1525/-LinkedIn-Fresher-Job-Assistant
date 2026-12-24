# AI Engineering Architecture

All AI calls run exclusively on the server through `server/src/services/ai/aiProvider.js` — controllers never call LLM APIs directly and API keys are never exposed to the client.

## Provider Abstraction

Configured via `AI_PRIMARY_PROVIDER` and `AI_FALLBACK_PROVIDERS` in `server/.env`:
- **OpenAI** (`OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL`)
- **Google Gemini** (`GEMINI_API_KEY`, `GEMINI_MODEL`)
- **Groq** (`GROQ_API_KEY`, `GROQ_MODEL`)
- **OpenAI-Compatible** (`AI_COMPAT_API_KEY`, `AI_COMPAT_BASE_URL`, `AI_COMPAT_MODEL`)

## Reliability & Governance

1. **Timeouts & Retries**: `AbortController` enforces `AI_REQUEST_TIMEOUT_MS`; transient 429/5xx errors retry with backoff up to `AI_MAX_RETRIES`, then fall back along `AI_FALLBACK_PROVIDERS` if configured.
2. **Structured Output Validation**: Every AI call passes a Zod schema (`generateStructuredJSON`). Invalid JSON or schema mismatches are rejected safely.
3. **Telemetry & Cost Estimation**: Every call logs provider, model, service name, prompt version, token usage, latency, status, and estimated USD cost to `AIUsage`.
4. **Prompt Injection Defense**: Untrusted inputs (job descriptions, uploaded resume text, candidate answers) are wrapped in `<untrusted_*>` delimiters with explicit system instructions treating them strictly as passive data.
5. **Factual Grounding**: Resume tailoring whitelists skills against verified candidate facts and prohibits inventing experience, certifications, or metrics. Application generation requires explicit per-action `aiDataConsent: true`.
6. **Graceful Degradation**: Deterministic algorithms power job matching, ATS analysis, skill gap analysis, baseline resume tailoring, curated interview banks, and coding sandbox tests even when no AI API key is configured.
