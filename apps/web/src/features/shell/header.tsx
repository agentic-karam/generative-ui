import type { User } from '@zuesly/contracts';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { UserMenu } from './user-menu';

export function Header({ user, title }: { user: User; title: ReactNode }) {
  return (
    <header className="flex h-header shrink-0 items-center gap-3 pr-2 pl-1">
      <div className="min-w-0 flex-1 truncate text-sm font-medium">{title}</div>
      <label className="hidden h-7 w-64 items-center gap-2 rounded-md border border-glass-edge bg-card px-2 text-sm text-muted-foreground backdrop-blur-md md:flex">
        <Search aria-hidden className="size-3.5" />
        <input
          placeholder="Search"
          aria-label="Search"
          className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
        />
      </label>
      <div className="flex flex-1 justify-end">
        <UserMenu user={user} />
      </div>
    </header>
  );
}
