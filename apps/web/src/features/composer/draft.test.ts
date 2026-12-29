import { describe, expect, it } from 'vitest';
import { MAX_DRAFTS, textToDoc, withDraft } from './draft';

describe('textToDoc', () => {
  it('makes one paragraph per line and keeps blank lines', () => {
    expect(textToDoc('a\n\nb').content).toEqual([
      { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
      { type: 'paragraph', content: [] },
      { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
    ]);
  });
});

describe('withDraft', () => {
  it('removes a draft that became empty', () => {
    const drafts = withDraft({}, 'thread:1', { text: 'hello', files: [] }, 1);
    expect(withDraft(drafts, 'thread:1', { text: '', files: [] }, 2)).toEqual({});
  });

  it('drops the least recently touched drafts past the cap', () => {
    let drafts = {};
    for (let i = 0; i <= MAX_DRAFTS; i += 1) drafts = withDraft(drafts, `thread:${i}`, { text: 'x', files: [] }, i);
    expect(Object.keys(drafts)).toHaveLength(MAX_DRAFTS);
    expect(drafts).not.toHaveProperty('thread:0');
  });
});
