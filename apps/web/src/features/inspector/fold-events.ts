import { describeChunk, isFoldable } from './describe-chunk';
import type { StreamEvent, StreamOp } from './types';

const PREVIEW_MAX = 160;

/**
 * Turns chunks into patch ops, folding consecutive deltas of one part into the
 * row before them. Pure and stateful per run, so the worker and the tests use
 * the same code.
 */
export function createFolder() {
  let seq = 0;
  let last: StreamEvent | null = null;

  return function fold(chunk: unknown, at: number, bytes: number): StreamOp | null {
    if (typeof chunk !== 'object' || chunk === null || typeof (chunk as { type?: unknown }).type !== 'string')
      return null;
    const typed = chunk as Record<string, unknown> & { type: string };
    const described = describeChunk(typed);

    if (last && isFoldable(typed.type) && last.type === typed.type && last.partId === described.partId) {
      last.count += 1;
      last.bytes += bytes;
      if (last.preview.length < PREVIEW_MAX) last.preview = (last.preview + described.preview).slice(0, PREVIEW_MAX);
      return { op: 'grow', seq: last.seq, count: last.count, bytes: last.bytes, preview: last.preview };
    }

    last = { seq: seq++, at, type: typed.type, ...described, count: 1, bytes, raw: chunk };
    return { op: 'add', event: { ...last } };
  };
}
