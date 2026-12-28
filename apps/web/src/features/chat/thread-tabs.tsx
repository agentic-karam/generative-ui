'use client';

import type { Thread } from '@zuesly/contracts';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { IconButton } from '@/components/ui/icon-button';
import { useApp } from '@/features/app';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';

export function ThreadTabs({ activeId }: { activeId: string }) {
  const { app, threads, base, role } = useApp();
  const router = useRouter();

  async function create() {
    const thread = await api<Thread>(`/apps/${app.id}/threads`, { method: 'POST' });
    router.push(`${base}?threadId=${thread.id}`);
    router.refresh();
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <nav aria-label="Chats" className="scrollbar-none flex min-w-0 items-center gap-0.5 overflow-x-auto">
        {threads.map((thread) => (
          <Link
            key={thread.id}
            href={`${base}?threadId=${thread.id}`}
            aria-current={thread.id === activeId ? 'page' : undefined}
            className={cn(
              'flex h-7 max-w-40 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted',
              thread.id === activeId && 'bg-muted text-foreground',
            )}
          >
            {thread.activeRunId && (
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-brand">
                <span className="sr-only">Running</span>
              </span>
            )}
            <span className="truncate">{thread.title}</span>
          </Link>
        ))}
      </nav>
      {role !== 'viewer' && (
        <IconButton label="New chat" onClick={create}>
          <Plus />
        </IconButton>
      )}
    </div>
  );
}
