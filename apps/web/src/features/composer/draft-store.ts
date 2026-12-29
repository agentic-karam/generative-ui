import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createIdbStorage, registerLocalData } from '@/lib/local-data';
import { type Draft, withDraft } from './draft';

type State = { drafts: Record<string, Draft> };

/** Unsent text and images per composer, kept on this device so a reload or a closed tab does not lose them. */
export const useDraftStore = create<State>()(
  persist((): State => ({ drafts: {} }), {
    name: 'drafts',
    version: 1,
    storage: createIdbStorage<State>('drafts', { writeDelayMs: 400 }),
    skipHydration: typeof window === 'undefined',
  }),
);

registerLocalData(() => {
  useDraftStore.setState({ drafts: {} });
});

export function saveDraft(key: string, draft: Omit<Draft, 'updatedAt'>): void {
  useDraftStore.setState((state) => ({ drafts: withDraft(state.drafts, key, draft, Date.now()) }));
}
