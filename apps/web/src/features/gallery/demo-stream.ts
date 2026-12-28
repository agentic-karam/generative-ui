import type { RecordedChunk } from '@zuesly/contracts';

const delta = (type: string, id: string, field: string, text: string, size: number) =>
  (text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? []).map((piece) => ({
    type,
    [type.startsWith('tool') ? 'toolCallId' : 'id']: id,
    [field]: piece,
  }));

const FILE = JSON.stringify({
  path: 'index.html',
  content:
    '<!doctype html>\n<html>\n  <body>\n    <h1>Counter</h1>\n    <button id="add">Add one</button>\n  </body>\n</html>\n',
});

/** A hand-written run in wire order, so the playground works with no server and no model. */
const CHUNKS: unknown[] = [
  { type: 'start', messageId: 'demo', messageMetadata: { model: 'demo', startedAt: 0 } },
  { type: 'data-agent-phase', data: { phase: 'thinking' }, transient: true },
  { type: 'start-step' },
  { type: 'reasoning-start', id: 'r1' },
  ...delta('reasoning-delta', 'r1', 'delta', 'A counter needs one page and one button.', 8),
  { type: 'reasoning-end', id: 'r1' },
  { type: 'text-start', id: 't1' },
  ...delta('text-delta', 't1', 'delta', 'I will build a **counter** in one file.', 6),
  { type: 'text-end', id: 't1' },
  { type: 'tool-input-start', toolCallId: 'c1', toolName: 'writeFile' },
  ...delta('tool-input-delta', 'c1', 'inputTextDelta', FILE, 12),
  { type: 'tool-input-available', toolCallId: 'c1', toolName: 'writeFile', input: JSON.parse(FILE) },
  { type: 'tool-output-available', toolCallId: 'c1', output: { path: 'index.html', bytes: 104, created: true } },
  { type: 'data-file-change', id: 'file:index.html', data: { path: 'index.html', op: 'create', bytes: 104 } },
  { type: 'finish-step' },
  { type: 'start-step' },
  { type: 'text-start', id: 't2' },
  ...delta('text-delta', 't2', 'delta', 'Done. The preview has the result.', 6),
  { type: 'text-end', id: 't2' },
  { type: 'finish-step' },
  { type: 'data-version', data: { versionId: 'demo', number: 2, label: 'Changed 1 file', fileCount: 1 } },
  { type: 'finish', messageMetadata: { finishedAt: 1800, totalTokens: 412 } },
];

export const DEMO_STREAM: RecordedChunk[] = CHUNKS.map((chunk, seq) => ({ seq, at: seq * 30, chunk }));
