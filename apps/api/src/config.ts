import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const LOCAL_ENV_FILE = resolve(import.meta.dirname, '../../../.env.local');
if (existsSync(LOCAL_ENV_FILE)) process.loadEnvFile(LOCAL_ENV_FILE);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4210),
  DATABASE_URL: z.string().default('postgres://zuesly:zuesly@localhost:5544/zuesly'),
  REDIS_URL: z.string().default('redis://localhost:6390'),
  /** Where the browser reaches the web app; the only origin CORS and cookies trust. */
  WEB_ORIGIN: z.string().default('http://localhost:3210'),
  /** Where the browser reaches this api directly: the sandboxed preview iframe loads from it. */
  PUBLIC_API_ORIGIN: z.string().default('http://localhost:4210'),
  /** Signs preview tokens. The default only exists so a fresh clone boots; production must set it. */
  PREVIEW_SECRET: z.preprocess(
    (value) => value || undefined,
    z.string().min(16).default('dev-only-preview-secret-change-me'),
  ),
  /** `mock`, or `<provider>:<model id>` with provider anthropic, openai or gateway. */
  ZUESLY_MODEL: z.string().default('mock'),
  /** Milliseconds between chunks of the mock model, so streaming is visible without a provider. */
  ZUESLY_MOCK_DELAY_MS: z.coerce.number().default(18),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  AI_GATEWAY_API_KEY: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

export type Config = z.infer<typeof schema>;

export const config: Config = (() => {
  const parsed = schema.parse(process.env);
  if (parsed.NODE_ENV === 'production' && parsed.PREVIEW_SECRET.startsWith('dev-only')) {
    throw new Error('PREVIEW_SECRET must be set in production');
  }
  return parsed;
})();
