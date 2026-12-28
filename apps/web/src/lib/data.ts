import 'server-only';
import type { App, Session, Thread } from '@zuesly/contracts';
import { cache } from 'react';
import { serverApi } from './api/server';

export type AppShellData = { app: App; role: 'owner' | 'editor' | 'viewer'; threads: Thread[]; previewToken: string };

/**
 * `cache` makes each loader run once per request, so a layout and the page
 * under it can both ask for the same data without a second api call.
 */
export const getSession = cache(() => serverApi<Session>('/auth/me'));
export const getApps = cache((orgSlug: string) =>
  serverApi<{ apps: App[] }>(`/orgs/${orgSlug}/apps`).then((r) => r.apps),
);
export const getAppShell = cache((orgSlug: string, appSlug: string) =>
  serverApi<AppShellData>(`/orgs/${orgSlug}/apps/${appSlug}`),
);
