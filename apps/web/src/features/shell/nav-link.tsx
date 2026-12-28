import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import type { NavItem } from './nav-config';

export function NavLink({ item, base, active }: { item: NavItem; base: string; active: boolean }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.segment ? `${base}/${item.segment}` : base}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex h-8 items-center gap-2 rounded-md px-2 text-sm font-medium transition-colors hover:bg-sidebar-accent',
          active && 'bg-sidebar-accent shadow-raised backdrop-blur-md',
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        <span className="flex-1 truncate">{item.label}</span>
        {item.badge && <Badge>{item.badge}</Badge>}
      </Link>
    </li>
  );
}
