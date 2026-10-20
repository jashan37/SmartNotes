import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Load server/.env when it exists (Node's built-in loader, no dotenv needed).
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().trim().min(1).default('mongodb://127.0.0.1:27017/smartnotes_final'),
  // Comma-separated list of origins allowed to call the API from a browser.
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('http'),
  // AI assistant (optional: without a key the rest of the app works and the AI panel says it's off)
  GEMINI_API_KEY: z.string().trim().optional().transform((key) => key || undefined),
  AI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  AI_THINKING: z.enum(['low', 'medium', 'high']).default('low'),
  // Optional Gemini image model (e.g. gemini-3.1-flash-image). Needs a plan with image generation.
  AI_IMAGE_MODEL: z.string().trim().optional().transform((model) => model || undefined),

  // Sign-in sessions (JWT in an httpOnly cookie)
  JWT_SECRET: z.string().trim().optional(),
  SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(14),

  // Per-user limits
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).default(20),
  AI_MONTHLY_LIMIT: z.coerce.number().int().min(0).default(200),
  STORAGE_LIMIT_MB: z.coerce.number().min(0.1).default(50),

  // Free hosting: visit the app's own address every 10 minutes so it never falls asleep
  // (see services/keepAwake.js). Render sets RENDER_EXTERNAL_URL to the app's public address.
  KEEP_AWAKE: z.stringbool().default(false),
  RENDER_EXTERNAL_URL: z.url().optional(),
});

const parsed = envSchema.safeParse(process.env);

// Fail fast: a bad config should stop the server at startup, not cause odd errors later.
if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

// In production a real secret is required: anyone who knows it could forge sign-ins.
if (parsed.data.NODE_ENV === 'production' && (parsed.data.JWT_SECRET ?? '').length < 32) {
  console.error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  process.exit(1);
}

export const env = {
  ...parsed.data,
  JWT_SECRET: parsed.data.JWT_SECRET || 'development-only-secret-do-not-use-in-production',
  storageLimitBytes: Math.round(parsed.data.STORAGE_LIMIT_MB * 1024 * 1024),
  isProduction: parsed.data.NODE_ENV === 'production',
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
};
