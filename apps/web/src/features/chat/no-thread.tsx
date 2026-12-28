'use client';

import type { Thread } from '@zuesly/contracts';
import { MessageSquarePlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useApp } from '@/features/app';
import { api } from '@/lib/api/client';

export function NoThread() {
  const { app, base } = useApp();
  const router = useRouter();

  async function create() {
    const thread = await api<Thread>(`/apps/${app.id}/threads`, { method: 'POST' });
    router.push(`${base}?threadId=${thread.id}`);
    router.refresh();
  }

  return (
    <EmptyState
      icon={<MessageSquarePlus />}
      title="No chats yet"
      hint="Start one to ask the agent for a change."
      action={
        <Button variant="primary" onClick={create}>
          New chat
        </Button>
      }
    />
  );
}
