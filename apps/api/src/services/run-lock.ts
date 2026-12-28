import { keys, redis, TTL } from '../lib/redis.ts';

const RELEASE = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`;

/** One generating run per thread. The value is the run id, so only the holder can release it. */
export async function acquireThreadLock(threadId: string, runId: string): Promise<boolean> {
  return (await redis.set(keys.threadLock(threadId), runId, 'EX', TTL.threadLockSec, 'NX')) === 'OK';
}

export async function releaseThreadLock(threadId: string, runId: string): Promise<void> {
  await redis.eval(RELEASE, 1, keys.threadLock(threadId), runId);
}

const REFRESH = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('EXPIRE', KEYS[1], ARGV[2]) end return 0`;

export async function refreshThreadLock(threadId: string, runId: string): Promise<void> {
  await redis.eval(REFRESH, 1, keys.threadLock(threadId), runId, TTL.threadLockSec);
}

export async function threadLockHolder(threadId: string): Promise<string | null> {
  return redis.get(keys.threadLock(threadId));
}
