'use client';

import type { User } from '@zuesly/contracts';
import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Menu } from '@/components/ui/menu';
import { MenuItem } from '@/components/ui/menu-item';
import { ThemeSwitch } from '@/features/theme';
import { api } from '@/lib/api/client';

export function UserMenu({ user }: { user: User }) {
  const router = useRouter();

  async function signOut() {
    await api('/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  return (
    <Menu
      align="end"
      trigger={
        <button
          type="button"
          aria-label="Account menu"
          className="grid size-7 place-items-center rounded-full bg-brand text-xs font-semibold text-brand-foreground"
        >
          {user.name.slice(0, 1).toUpperCase()}
        </button>
      }
    >
      <div className="px-2 py-1.5">
        <p className="font-medium">{user.name}</p>
        <p className="text-xs text-muted-foreground">{user.email}</p>
      </div>
      <div className="px-2 pb-1.5">
        <ThemeSwitch />
      </div>
      <MenuItem onSelect={signOut}>
        <LogOut aria-hidden /> Sign out
      </MenuItem>
    </Menu>
  );
}
