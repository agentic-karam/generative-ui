'use client';

import { useInspectorStore } from './inspector-store';

/** `version` changes on every applied patch batch (at most once per animation frame); `runs` is patched in place. */
export function useInspector() {
  return useInspectorStore();
}
