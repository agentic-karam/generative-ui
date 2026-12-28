import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { z } from 'zod';
import { HttpError, unauthorized } from '../lib/errors.ts';
import { readSession, SESSION_COOKIE } from '../services/sessions.ts';

export type Env = { Variables: { userId: string } };

export const requireUser = createMiddleware<Env>(async (c, next) => {
  const userId = await readSession(getCookie(c, SESSION_COOKIE));
  if (!userId) throw unauthorized();
  c.set('userId', userId);
  await next();
});

/** Parses a JSON body against a schema; a mismatch is a 400 naming the first bad field. */
export async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new HttpError(400, 'invalid_request', `${issue?.path.join('.') || 'body'}: ${issue?.message ?? 'invalid'}`);
}
