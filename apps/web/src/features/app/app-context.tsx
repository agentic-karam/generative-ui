'use client';

import type { App, Thread } from '@zuesly/contracts';
import { createContext, type ReactNode, use } from 'react';

export type AppContextValue = {
  app: App;
  orgSlug: string;
  role: 'owner' | 'editor' | 'viewer';
  threads: Thread[];
  /** The app's root path, without a trailing slash. */
  base: string;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ value, children }: { value: AppContextValue; children: ReactNode }) {
  return <AppContext value={value}>{children}</AppContext>;
}

export function useApp(): AppContextValue {
  const value = use(AppContext);
  if (!value) throw new Error('useApp must be used under an app route');
  return value;
}
