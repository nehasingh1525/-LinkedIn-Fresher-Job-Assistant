import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverEnvPath = path.resolve(__dirname, '../../.env');

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: serverEnvPath });
}

const boolString = z.preprocess(
  (val) => val === true || val === 'true' || val === '1',
  z.boolean()
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/linkedin_fresher_assistant'),
  JWT_SECRET: z.string({
    error: 'JWT_SECRET is required (at least 32 characters). Set it in server/.env.'
  }).min(32, 'JWT_SECRET must contain at least 32 characters.'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  APP_BASE_URL: z.string().default('http://localhost:5173'),

  // AI Provider Configuration
  AI_PRIMARY_PROVIDER: z.enum(['openai', 'gemini', 'groq', 'openai_compatible']).default('openai'),
  AI_FALLBACK_PROVIDERS: z.string().default(''),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(3000).max(120000).default(35000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),

  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),

  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),

  AI_COMPAT_API_KEY: z.string().optional().default(''),
  AI_COMPAT_BASE_URL: z.string().optional().default(''),
  AI_COMPAT_MODEL: z.string().optional().default(''),

  // Authorized Job Feed Integrations (optional)
  ADZUNA_APP_ID: z.string().optional().default(''),
  ADZUNA_APP_KEY: z.string().optional().default(''),
  ADZUNA_COUNTRY: z.string().default('in'),
  JOB_FEED_TIMEOUT_MS: z.coerce.number().int().min(2000).max(30000).default(10000),

  // Email / SMTP (optional)
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: boolString.default(false),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('NextStep <noreply@nextstep.local>'),

  // Bootstrap Admin (optional)
  ADMIN_EMAIL: z.string().optional().default('')
});

export function loadEnv(overrides = {}) {
  const raw = { ...process.env, ...overrides };
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const env = parsed.data;
  env.fallbackProviderList = env.AI_FALLBACK_PROVIDERS
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => ['openai', 'gemini', 'groq', 'openai_compatible'].includes(s));
  return env;
}

let cachedEnv = null;

export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = loadEnv();
  }
  return cachedEnv;
}

export function resetEnvCache() {
  cachedEnv = null;
}
