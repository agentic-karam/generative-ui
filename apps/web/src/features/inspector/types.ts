export type EventGroup = 'lifecycle' | 'text' | 'reasoning' | 'tool' | 'data' | 'meta' | 'error';

/** One row of the stream inspector: a chunk, or a run of same-kind deltas folded into one. */
export type StreamEvent = {
  seq: number;
  /** Milliseconds since the run's first byte. */
  at: number;
  type: string;
  group: EventGroup;
  /** The part this chunk belongs to (text id, tool call id, data id), when it has one. */
  partId: string | null;
  label: string;
  /** What the client does with it, in one sentence. */
  effect: string;
  /** How many wire chunks this row stands for. */
  count: number;
  bytes: number;
  preview: string;
  /** The first chunk of the row, as sent. */
  raw: unknown;
};

/**
 * The worker never sends the whole event list. It sends patches: `add` a new
 * row, or `grow` the last row when another delta of the same part arrived.
 * A 2,000-delta answer therefore costs a few dozen small messages.
 */
export type StreamOp =
  { op: 'add'; event: StreamEvent } | { op: 'grow'; seq: number; count: number; bytes: number; preview: string };

export type RunStatus = 'streaming' | 'done' | 'error';
export type RunSource = 'live' | 'resumed' | 'recorded';

export type WorkerInbound =
  | { type: 'start'; runId: string }
  | { type: 'bytes'; runId: string; buffer: ArrayBuffer }
  | { type: 'end'; runId: string }
  | { type: 'load'; runId: string; chunks: { at: number; chunk: unknown }[] };

export type WorkerOutbound =
  { type: 'patch'; runId: string; ops: StreamOp[]; bytes: number; chunks: number } | { type: 'end'; runId: string };
