'use client';

import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { createPreviewStore, type PreviewState, type PreviewStore } from './preview-store';

type Value = { store: PreviewStore; src: string };

const PreviewContext = createContext<Value | null>(null);

export function PreviewProvider({ src, children }: { src: string; children: ReactNode }) {
  const [store] = useState(createPreviewStore);

  useEffect(() => {
    window.addEventListener('message', store.handleMessage);
    return () => window.removeEventListener('message', store.handleMessage);
  }, [store]);

  return <PreviewContext value={{ store, src }}>{children}</PreviewContext>;
}

export function usePreviewStore(): PreviewStore {
  return usePreviewValue().store;
}

export function usePreviewSrc(): string {
  return usePreviewValue().src;
}

export function usePreview<T>(select: (state: PreviewState) => T): T {
  return useStore(usePreviewValue().store.state, select);
}

function usePreviewValue(): Value {
  const value = use(PreviewContext);
  if (!value) throw new Error('Preview hooks must be used under PreviewProvider');
  return value;
}
