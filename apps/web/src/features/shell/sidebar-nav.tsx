'use client';

import { usePathname } from 'next/navigation';
import { APP_NAV } from './nav-config';
import { NavLink } from './nav-link';

export function SidebarNav({ base }: { base: string }) {
  const pathname = usePathname();
  const current = pathname.slice(base.length).split('/')[1] ?? '';

  return (
    <nav aria-label="App sections" className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-2">
      {APP_NAV.map((group) => (
        <div key={group.label} className="mt-3 first:mt-1">
          <p className="flex h-6 items-center px-2 text-xs font-medium text-foreground/70">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <NavLink key={item.segment} item={item} base={base} active={item.segment === current} />
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
