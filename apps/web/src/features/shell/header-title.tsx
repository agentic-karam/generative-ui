'use client';

import type { App } from '@zuesly/contracts';
import { useParams } from 'next/navigation';

export function HeaderTitle({ apps }: { apps: App[] }) {
  const { appSlug } = useParams<{ appSlug?: string }>();
  return <>{apps.find((app) => app.slug === appSlug)?.name ?? 'Home'}</>;
}
