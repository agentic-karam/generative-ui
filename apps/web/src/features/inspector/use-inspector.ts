'use client';

import { useSyncExternalStore } from 'react';
import { inspectorStore } from './inspector-store';

/** `version` changes on every applied patch batch (at most once per animation frame); `runs` is patched in place. */
export function useInspector() {
  return useSyncExternalStore(inspectorStore.subscribe, inspectorStore.getState, inspectorStore.getState);
}
