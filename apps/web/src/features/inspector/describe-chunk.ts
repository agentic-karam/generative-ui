import type { EventGroup } from './types';

type Described = { group: EventGroup; partId: string | null; label: string; effect: string; preview: string };
type Chunk = Record<string, unknown> & { type: string };

const str = (value: unknown): string =>
  typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value);
const clip = (value: string, max = 160): string => (value.length > max ? `${value.slice(0, max)}…` : value);

const FIXED: Record<string, Omit<Described, 'partId' | 'preview'>> = {
  start: {
    group: 'lifecycle',
    label: 'Message start',
    effect: 'Creates the assistant message (or continues the one with this id).',
  },
  'start-step': { group: 'lifecycle', label: 'Step start', effect: 'Adds a step-start part: one model call begins.' },
  'finish-step': { group: 'lifecycle', label: 'Step finish', effect: 'Closes the step. Nothing renders.' },
  finish: { group: 'lifecycle', label: 'Message finish', effect: 'Merges final metadata; useChat goes to "ready".' },
  abort: { group: 'lifecycle', label: 'Aborted', effect: 'The run was stopped; the message keeps what it has.' },
  error: { group: 'error', label: 'Error', effect: 'useChat sets `error` and goes to "error".' },
  'message-metadata': { group: 'meta', label: 'Message metadata', effect: 'Shallow-merged into message.metadata.' },
  'text-start': { group: 'text', label: 'Text start', effect: 'Adds an empty text part in state "streaming".' },
  'text-delta': { group: 'text', label: 'Text delta', effect: 'Appends to the text part; Markdown re-renders.' },
  'text-end': { group: 'text', label: 'Text end', effect: 'Marks the text part "done".' },
  'reasoning-start': {
    group: 'reasoning',
    label: 'Reasoning start',
    effect: 'Adds a reasoning part; the Thought row opens.',
  },
  'reasoning-delta': { group: 'reasoning', label: 'Reasoning delta', effect: 'Appends to the reasoning part.' },
  'reasoning-end': {
    group: 'reasoning',
    label: 'Reasoning end',
    effect: 'Marks reasoning "done"; the Thought row collapses.',
  },
  'tool-input-start': {
    group: 'tool',
    label: 'Tool input start',
    effect: 'Adds a tool part in state "input-streaming".',
  },
  'tool-input-delta': {
    group: 'tool',
    label: 'Tool input delta',
    effect: 'Partial JSON is repaired and parsed into part.input as it grows.',
  },
  'tool-input-available': {
    group: 'tool',
    label: 'Tool call',
    effect: 'Input is complete and validated: state "input-available".',
  },
  'tool-input-error': {
    group: 'error',
    label: 'Tool input error',
    effect: 'The input failed validation: state "output-error".',
  },
  'tool-approval-request': {
    group: 'tool',
    label: 'Approval request',
    effect: 'State "approval-requested": the card shows Allow and Deny.',
  },
  'tool-output-available': {
    group: 'tool',
    label: 'Tool result',
    effect: 'State "output-available": the card shows its result.',
  },
  'tool-output-error': {
    group: 'error',
    label: 'Tool error',
    effect: 'State "output-error": the card shows the error.',
  },
  'tool-output-denied': { group: 'tool', label: 'Tool denied', effect: 'State "output-denied".' },
};

function describeData(chunk: Chunk): Described {
  const name = chunk.type.slice(5);
  const transient = chunk.transient === true;
  return {
    group: 'data',
    partId: typeof chunk.id === 'string' ? chunk.id : null,
    label: `Data: ${name}${transient ? ' (transient)' : ''}`,
    effect: transient
      ? 'Delivered to onData only; never stored in message.parts.'
      : chunk.id
        ? 'Upserts the data part with this id in message.parts.'
        : 'Appends a data part to message.parts.',
    preview: clip(str(chunk.data)),
  };
}

export function describeChunk(chunk: Chunk): Described {
  if (chunk.type.startsWith('data-')) return describeData(chunk);
  const fixed = FIXED[chunk.type] ?? {
    group: 'meta' as const,
    label: chunk.type,
    effect: 'No renderer for this chunk type.',
  };
  const tool = typeof chunk.toolName === 'string' ? chunk.toolName : '';
  const partId = str(chunk.toolCallId ?? chunk.id) || null;
  const body =
    chunk.delta ??
    chunk.inputTextDelta ??
    chunk.input ??
    chunk.output ??
    chunk.errorText ??
    chunk.messageMetadata ??
    chunk.messageId;
  return { ...fixed, partId, label: tool ? `${fixed.label}: ${tool}` : fixed.label, preview: clip(str(body)) };
}

/** Delta chunks of one part fold into a single row. */
export function isFoldable(type: string): boolean {
  return type === 'text-delta' || type === 'reasoning-delta' || type === 'tool-input-delta';
}
