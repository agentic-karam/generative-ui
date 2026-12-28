'use client';

import type { App } from '@zuesly/contracts';
import { ChevronsUpDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Menu } from '@/components/ui/menu';
import { MenuItem } from '@/components/ui/menu-item';

export function AppSwitcher({ apps, current, orgSlug }: { apps: App[]; current: App | undefined; orgSlug: string }) {
  const router = useRouter();
  return (
    <Menu
      trigger={
        <button
          type="button"
          className="flex h-8 w-full items-center justify-between gap-2 rounded-md border border-glass-edge bg-card px-2 text-sm font-medium backdrop-blur-md hover:bg-card-hover"
        >
          <span className="truncate">{current?.name ?? 'Choose an app'}</span>
          <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      }
    >
      {apps.length === 0 && <p className="px-2 py-1.5 text-muted-foreground">No apps yet</p>}
      {apps.map((app) => (
        <MenuItem
          key={app.id}
          selected={app.id === current?.id}
          onSelect={() => router.push(`/org/${orgSlug}/app/${app.slug}`)}
        >
          {app.name}
        </MenuItem>
      ))}
    </Menu>
  );
}
