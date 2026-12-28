import type { ReactNode } from 'react';
import { AppProvider } from '@/features/app/app-context';
import { PreviewProvider } from '@/features/preview/preview-context';
import { getAppShell } from '@/lib/data';
import { PREVIEW_ORIGIN } from '@/lib/env';

type Props = { children: ReactNode; params: Promise<{ orgSlug: string; appSlug: string }> };

export default async function AppLayout({ children, params }: Props) {
  const { orgSlug, appSlug } = await params;
  const { app, role, threads, previewToken } = await getAppShell(orgSlug, appSlug);

  return (
    <AppProvider value={{ app, role, threads, orgSlug, base: `/org/${orgSlug}/app/${appSlug}` }}>
      <PreviewProvider src={`${PREVIEW_ORIGIN}/preview/${previewToken}/index.html`}>{children}</PreviewProvider>
    </AppProvider>
  );
}
