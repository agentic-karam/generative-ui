import { randomBytes } from 'node:crypto';
import { keys, redis, TTL } from '../lib/redis.ts';

export const SESSION_COOKIE = 'zuesly_session';

/** A session is an opaque random token mapped to a user id in Redis: revoking one is a single DEL. */
export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await redis.set(keys.session(token), userId, 'EX', TTL.sessionSec);
  return token;
}

/** Reading a session also slides its expiry, so an active owner is never signed out mid-use. */
export async function readSession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  return redis.getex(keys.session(token), 'EX', TTL.sessionSec);
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (token) await redis.del(keys.session(token));
}
