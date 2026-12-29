'use client';

import { useSyncExternalStore } from 'react';

type Persisted = { persist: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void } };

/** True once a persisted store has read its saved state; false on the server and until then. */
export function useHydrated(store: Persisted): boolean {
  return useSyncExternalStore(
    store.persist.onFinishHydration,
    () => store.persist.hasHydrated(),
    () => false,
  );
}
