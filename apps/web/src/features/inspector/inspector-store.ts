import { create } from 'zustand';
import type { RunSource, RunStatus, StreamEvent, StreamOp, WorkerInbound, WorkerOutbound } from './types';

export type InspectorRun = {
  id: string;
  label: string;
  source: RunSource;
  status: RunStatus;
  startedAt: number;
  events: StreamEvent[];
  bytes: number;
  chunks: number;
};

type State = { runs: InspectorRun[]; version: number };

/** State only: the actions below live outside it because they also drive the worker and the frame queue. */
export const useInspectorStore = create<State>(() => ({ runs: [], version: 0 }));
let worker: Worker | null = null;
let frame: number | null = null;
const queue: WorkerOutbound[] = [];

/** Rows are patched in place and `version` bumps, so a 5,000-row list is never copied per frame. */
function applyOps(run: InspectorRun, ops: StreamOp[]) {
  for (const op of ops) {
    if (op.op === 'add') {
      run.events.push(op.event);
      if (op.event.group === 'error') run.status = 'error';
      continue;
    }
    const row = run.events[op.seq];
    if (row) run.events[op.seq] = { ...row, count: op.count, bytes: op.bytes, preview: op.preview };
  }
}

/** Worker messages can outpace the display; they wait here and land once per animation frame. */
function drain() {
  frame = null;
  for (const message of queue.splice(0)) {
    const run = useInspectorStore.getState().runs.find((candidate) => candidate.id === message.runId);
    if (!run) continue;
    if (message.type === 'patch') {
      applyOps(run, message.ops);
      run.bytes = message.bytes;
      run.chunks = message.chunks;
    } else if (run.status === 'streaming') {
      run.status = 'done';
    }
  }
  emit();
}

function emit(runs?: InspectorRun[]) {
  useInspectorStore.setState((state) => ({ runs: runs ?? state.runs, version: state.version + 1 }));
}

function send(message: WorkerInbound, transfer: Transferable[] = []) {
  if (!worker) {
    worker = new Worker(new URL('./sse.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<WorkerOutbound>) => {
      queue.push(data);
      if (frame === null) frame = requestAnimationFrame(drain);
    };
  }
  worker.postMessage(message, transfer);
}

const MAX_RUNS = 20;

function addRun(id: string, label: string, source: RunSource) {
  const run: InspectorRun = {
    id,
    label,
    source,
    status: 'streaming',
    startedAt: Date.now(),
    events: [],
    bytes: 0,
    chunks: 0,
  };
  const { runs } = useInspectorStore.getState();
  emit([...runs.filter((candidate) => candidate.id !== id), run].slice(-MAX_RUNS));
}

export const inspectorStore = {
  /** Reads one branch of a tee'd response body and feeds the worker; the other branch goes to useChat untouched. */
  async recordStream(id: string, label: string, source: RunSource, body: ReadableStream<Uint8Array>) {
    addRun(id, label, source);
    send({ type: 'start', runId: id });
    const reader = body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const buffer = value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer;
        send({ type: 'bytes', runId: id, buffer }, [buffer]);
      }
    } catch {
      // The request was aborted (stop, or the tab moved on); what arrived is still worth showing.
    } finally {
      send({ type: 'end', runId: id });
    }
  },
  loadRecorded(id: string, label: string, chunks: { at: number; chunk: unknown }[]) {
    addRun(id, label, 'recorded');
    send({ type: 'load', runId: id, chunks });
  },
  clear: () => emit([]),
};
