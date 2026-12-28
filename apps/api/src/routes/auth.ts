import { loginRequestSchema } from '@zuesly/contracts';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { config } from '../config.ts';
import { body, type Env, requireUser } from '../http/context.ts';
import { unauthorized } from '../lib/errors.ts';
import { TTL } from '../lib/redis.ts';
import { findOrCreateUser, loadSession } from '../services/accounts.ts';
import { enforceRateLimit } from '../services/rate-limit.ts';
import { createSession, destroySession, SESSION_COOKIE } from '../services/sessions.ts';

export const authRoutes = new Hono<Env>();

/**
 * Development sign-in: an email is taken at its word. The session mechanics
 * behind it are the production ones, so swapping this route for OIDC or a
 * magic link changes nothing downstream.
 */
authRoutes.post('/login', async (c) => {
  const { email, name } = await body(c, loginRequestSchema);
  await enforceRateLimit('login', email.toLowerCase(), 10, 60);
  const user = await findOrCreateUser(email, name);
  setCookie(c, SESSION_COOKIE, await createSession(user.id), {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.NODE_ENV === 'production',
    path: '/',
    maxAge: TTL.sessionSec,
  });
  return c.json(await loadSession(user.id));
});

authRoutes.post('/logout', async (c) => {
  await destroySession(getCookie(c, SESSION_COOKIE));
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

authRoutes.get('/me', requireUser, async (c) => {
  const session = await loadSession(c.get('userId'));
  if (!session) throw unauthorized();
  return c.json(session);
});
