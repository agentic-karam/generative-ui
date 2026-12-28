import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Header } from '@/features/shell/header';
import { HeaderTitle } from '@/features/shell/header-title';
import { Sidebar } from '@/features/shell/sidebar';
import { getApps, getSession } from '@/lib/data';

type Props = { children: ReactNode; params: Promise<{ orgSlug: string }> };

export default async function OrgLayout({ children, params }: Props) {
  const { orgSlug } = await params;
  const [session, apps] = await Promise.all([getSession(), getApps(orgSlug)]);
  const org = session.orgs.find((o) => o.slug === orgSlug);
  if (!org) notFound();

  return (
    <div className="flex h-svh overflow-hidden">
      <Sidebar org={org} apps={apps} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={session.user} title={<HeaderTitle apps={apps} />} />
        <main className="mr-2 mb-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl glass">{children}</main>
      </div>
    </div>
  );
}
