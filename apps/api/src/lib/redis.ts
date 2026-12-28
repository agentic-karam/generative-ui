import { Redis } from 'ioredis';
import { config } from '../config.ts';

/** Commands and blocking reads need separate connections: a blocked XREAD stalls everything queued behind it. */
export const redis = new Redis(config.REDIS_URL, { maxRetriesPerRequest: 3 });

export function createBlockingRedis(): Redis {
  return new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
}

/** Every key this service writes, in one place, so a prefix or TTL is never invented at a call site. */
export const keys = {
  session: (token: string) => `zuesly:sess:${token}`,
  runStream: (runId: string) => `zuesly:run:${runId}:chunks`,
  runCancel: (runId: string) => `zuesly:run:${runId}:cancel`,
  threadLock: (threadId: string) => `zuesly:thread:${threadId}:lock`,
  rate: (scope: string, id: string) => `zuesly:rate:${scope}:${id}`,
} as const;

export const TTL = {
  sessionSec: 60 * 60 * 24 * 30,
  runStreamSec: 60 * 60,
  threadLockSec: 60 * 10,
} as const;
