import { describe, expect, it } from 'vitest';
import { createFolder } from './fold-events';

describe('createFolder', () => {
  it('folds consecutive deltas of one part into a growing row', () => {
    const fold = createFolder();
    expect(fold({ type: 'text-start', id: 't1' }, 0, 10)).toMatchObject({
      op: 'add',
      event: { seq: 0, group: 'text' },
    });
    expect(fold({ type: 'text-delta', id: 't1', delta: 'Hel' }, 1, 20)).toMatchObject({
      op: 'add',
      event: { seq: 1, count: 1 },
    });
    expect(fold({ type: 'text-delta', id: 't1', delta: 'lo' }, 2, 20)).toEqual({
      op: 'grow',
      seq: 1,
      count: 2,
      bytes: 40,
      preview: 'Hello',
    });
  });

  it('starts a new row when the part changes', () => {
    const fold = createFolder();
    fold({ type: 'text-delta', id: 't1', delta: 'a' }, 0, 1);
    expect(fold({ type: 'text-delta', id: 't2', delta: 'b' }, 1, 1)).toMatchObject({
      op: 'add',
      event: { seq: 1, partId: 't2' },
    });
  });

  it('labels tools and marks transient data parts', () => {
    const fold = createFolder();
    expect(fold({ type: 'tool-input-start', toolCallId: 'c1', toolName: 'writeFile' }, 0, 1)).toMatchObject({
      event: { label: 'Tool input start: writeFile', partId: 'c1', group: 'tool' },
    });
    expect(fold({ type: 'data-agent-phase', data: { phase: 'thinking' }, transient: true }, 0, 1)).toMatchObject({
      event: { label: 'Data: agent-phase (transient)', group: 'data' },
    });
  });

  it('drops anything that is not a chunk', () => {
    expect(createFolder()('nope', 0, 1)).toBeNull();
  });
});
