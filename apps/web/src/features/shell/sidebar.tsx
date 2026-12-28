'use client';

import type { App, Org } from '@zuesly/contracts';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppSwitcher } from './app-switcher';
import { Logo } from './logo';
import { SidebarNav } from './sidebar-nav';

export function Sidebar({ org, apps }: { org: Org; apps: App[] }) {
  const { appSlug } = useParams<{ appSlug?: string }>();
  const current = apps.find((app) => app.slug === appSlug);
  const home = `/org/${org.slug}`;

  return (
    <aside className="flex w-sidebar shrink-0 flex-col">
      <div className="flex h-header items-center px-4">
        <Link href={home} aria-label="Zuesly home">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-col gap-2 px-3 pb-1">
        <Link
          href={home}
          className="flex h-8 items-center gap-2 rounded-full border border-brand/60 bg-card px-2.5 text-sm font-medium backdrop-blur-md hover:bg-card-hover"
        >
          <Plus aria-hidden className="size-4" /> New app
        </Link>
        <AppSwitcher apps={apps} current={current} orgSlug={org.slug} />
      </div>
      {current ? <SidebarNav base={`${home}/app/${current.slug}`} /> : <div className="flex-1" />}
      <div className="border-t border-border-faint px-4 py-3">
        <p className="text-xs font-medium text-foreground/70">Organization</p>
        <p className="mt-1 truncate text-sm font-medium">{org.name}</p>
      </div>
    </aside>
  );
}
