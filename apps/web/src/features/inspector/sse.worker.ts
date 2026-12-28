/// <reference lib="webworker" />
import { createFolder } from './fold-events';
import { createSseParser } from './sse-parser';
import type { StreamOp, WorkerInbound, WorkerOutbound } from './types';

/**
 * Parsing and describing every chunk happens here, off the main thread, so a
 * fast stream never competes with React for the frame. The main thread only
 * applies the patches this worker flushes every FLUSH_MS.
 */
const FLUSH_MS = 48;

type Run = {
  parser: ReturnType<typeof createSseParser>;
  fold: ReturnType<typeof createFolder>;
  startedAt: number;
  pending: StreamOp[];
  bytes: number;
  chunks: number;
};

const runs = new Map<string, Run>();
let timer: ReturnType<typeof setTimeout> | null = null;

const post = (message: WorkerOutbound) => (self as DedicatedWorkerGlobalScope).postMessage(message);

function flush() {
  timer = null;
  for (const [runId, run] of runs) {
    if (run.pending.length === 0) continue;
    post({ type: 'patch', runId, ops: run.pending, bytes: run.bytes, chunks: run.chunks });
    run.pending = [];
  }
}

function push(run: Run, chunk: unknown, at: number, bytes: number) {
  const op = run.fold(chunk, at, bytes);
  if (!op) return;
  run.chunks += 1;
  run.bytes += bytes;
  run.pending.push(op);
  if (timer === null) timer = setTimeout(flush, FLUSH_MS);
}

function open(runId: string): Run {
  const run: Run = {
    fold: createFolder(),
    startedAt: performance.now(),
    pending: [],
    bytes: 0,
    chunks: 0,
    parser: createSseParser((data) => {
      if (data === '[DONE]') return;
      try {
        push(run, JSON.parse(data), performance.now() - run.startedAt, data.length);
      } catch {
        push(
          run,
          { type: 'error', errorText: `Unparseable frame: ${data.slice(0, 80)}` },
          performance.now() - run.startedAt,
          data.length,
        );
      }
    }),
  };
  runs.set(runId, run);
  return run;
}

function close(runId: string) {
  flush();
  runs.delete(runId);
  post({ type: 'end', runId });
}

self.onmessage = ({ data }: MessageEvent<WorkerInbound>) => {
  if (data.type === 'start') open(data.runId);
  if (data.type === 'bytes') runs.get(data.runId)?.parser.push(new Uint8Array(data.buffer));
  if (data.type === 'end') {
    runs.get(data.runId)?.parser.end();
    close(data.runId);
  }
  if (data.type === 'load') {
    const run = open(data.runId);
    for (const { at, chunk } of data.chunks) push(run, chunk, at, JSON.stringify(chunk).length);
    close(data.runId);
  }
};
