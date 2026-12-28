import { tooMany } from '../lib/errors.ts';
import { keys, redis } from '../lib/redis.ts';

/**
 * Fixed-window counter. INCR and the first EXPIRE run in one script so a crash
 * between them can never leave a counter without a TTL, which would block that
 * user forever.
 */
const SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}`;

export async function enforceRateLimit(scope: string, id: string, limit: number, windowSec: number): Promise<void> {
  const [count, ttl] = (await redis.eval(SCRIPT, 1, keys.rate(scope, id), windowSec)) as [number, number];
  if (count > limit) throw tooMany(Math.max(ttl, 1));
}
