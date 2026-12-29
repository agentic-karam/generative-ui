import type { FileUIPart } from 'ai';

export type Draft = { text: string; files: FileUIPart[]; updatedAt: number };

export const MAX_DRAFTS = 30;

/** The editor document for plain text: one paragraph per line, which is how the composer reads it back. */
export function textToDoc(text: string) {
  return {
    type: 'doc',
    content: text.split('\n').map((line) => ({
      type: 'paragraph',
      content: line ? [{ type: 'text', text: line }] : [],
    })),
  };
}

/** Sets or removes one draft, then keeps only the most recently touched ones. */
export function withDraft(drafts: Record<string, Draft>, key: string, draft: Omit<Draft, 'updatedAt'>, now: number) {
  const next = { ...drafts };
  if (draft.text === '' && draft.files.length === 0) delete next[key];
  else next[key] = { ...draft, updatedAt: now };
  const newest = Object.entries(next)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_DRAFTS);
  return Object.fromEntries(newest);
}
