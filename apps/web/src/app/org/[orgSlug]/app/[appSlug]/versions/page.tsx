import type { Version } from '@zuesly/contracts';
import type { Metadata } from 'next';
import { VersionsView } from '@/features/versions/versions-view';
import { serverApi } from '@/lib/api/server';
import { type AppPageProps, appFromParams } from '@/lib/app-page';
import { PREVIEW_ORIGIN } from '@/lib/env';

export const metadata: Metadata = { title: 'Versions' };

export default async function VersionsPage({ params }: AppPageProps) {
  const { app } = await appFromParams(params);
  const { versions } = await serverApi<{ versions: Version[] }>(`/apps/${app.id}/versions`);
  return <VersionsView versions={versions} previewOrigin={PREVIEW_ORIGIN} />;
}
