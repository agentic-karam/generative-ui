import { EventEmitter } from 'node:events';
import type { RecordedChunk } from '@zuesly/contracts';
import { createBlockingRedis, keys, redis, TTL } from '../lib/redis.ts';

/**
 * A run's output is an append-only Redis Stream, one entry per UI message
 * chunk. The request that started the run and every later reconnect read it
 * the same way: replay from the start, then follow. That is what makes a run
 * resumable, and it is why generation never depends on an open HTTP response.
 *
 * Following is driven by pub/sub rather than XREAD BLOCK: a blocking read
 * holds one Redis connection per viewer, while this needs two per process
 * however many streams are open.
 */
const TICK = 'zuesly:run-tick';
const CANCEL = 'zuesly:run-cancel';
const END_FIELD = 'end';
const KEEPALIVE_MS = 15_000;

const local = new EventEmitter();
local.setMaxListeners(0);

let subscriber: ReturnType<typeof createBlockingRedis> | null = null;

function ensureSubscriber(): void {
  if (subscriber) return;
  subscriber = createBlockingRedis();
  void subscriber.subscribe(TICK, CANCEL);
  subscriber.on('message', (channel, runId) => {
    local.emit(`${channel === TICK ? 'tick' : 'cancel'}:${runId}`);
  });
}

export async function appendChunk(runId: string, chunk: unknown): Promise<void> {
  const key = keys.runStream(runId);
  await redis
    .multi()
    .xadd(key, '*', 'c', JSON.stringify(chunk), 'at', Date.now())
    .expire(key, TTL.runStreamSec)
    .publish(TICK, runId)
    .exec();
}

export async function endRunLog(runId: string): Promise<void> {
  const key = keys.runStream(runId);
  await redis.multi().xadd(key, '*', END_FIELD, '1').expire(key, TTL.runStreamSec).publish(TICK, runId).exec();
}

export async function requestCancel(runId: string): Promise<void> {
  await redis.publish(CANCEL, runId);
}

/** Fires on whichever api replica owns the run, wherever the stop request landed. */
export function onCancel(runId: string, handler: () => void): () => void {
  ensureSubscriber();
  local.once(`cancel:${runId}`, handler);
  return () => local.off(`cancel:${runId}`, handler);
}

type Entry = [id: string, fields: string[]];

function field(fields: string[], name: string): string | undefined {
  const i = fields.indexOf(name);
  return i === -1 ? undefined : fields[i + 1];
}

export async function readRecordedChunks(runId: string): Promise<RecordedChunk[]> {
  const entries = (await redis.xrange(keys.runStream(runId), '-', '+')) as Entry[];
  const out: RecordedChunk[] = [];
  for (const [, fields] of entries) {
    const raw = field(fields, 'c');
    if (raw) out.push({ seq: out.length, at: Number(field(fields, 'at')), chunk: JSON.parse(raw) });
  }
  return out;
}

export type TailEvent = { type: 'chunk'; json: string } | { type: 'keepalive' };

/** Yields every chunk of a run from the beginning, then new ones as they land, until the run ends. */
export async function* tailRun(runId: string, signal: AbortSignal): AsyncGenerator<TailEvent> {
  ensureSubscriber();
  const key = keys.runStream(runId);
  let cursor = '0';
  let wake: (() => void) | null = null;
  let ticked = false;
  const onTick = () => {
    ticked = true;
    wake?.();
  };
  local.on(`tick:${runId}`, onTick);
  signal.addEventListener('abort', onTick);

  try {
    while (!signal.aborted) {
      ticked = false;
      const entries = (await redis.xrange(key, `(${cursor}`, '+', 'COUNT', 500)) as Entry[];
      for (const [id, fields] of entries) {
        cursor = id;
        if (field(fields, END_FIELD)) return;
        const json = field(fields, 'c');
        if (json) yield { type: 'chunk', json };
      }
      // A tick that landed during the read above has no waiter yet; read again instead of sleeping on it.
      if (entries.length > 0 || ticked) continue;

      const timedOut = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(true), KEEPALIVE_MS);
        wake = () => {
          clearTimeout(timer);
          resolve(false);
        };
      });
      wake = null;
      if (timedOut) {
        if (!(await redis.exists(key))) return;
        yield { type: 'keepalive' };
      }
    }
  } finally {
    local.off(`tick:${runId}`, onTick);
    signal.removeEventListener('abort', onTick);
  }
}
