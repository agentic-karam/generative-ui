'use client';

import type { App, Thread } from '@zuesly/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { stashPendingPrompt } from '@/features/chat';
import type { ComposerMode } from '@/features/composer';
import { Composer } from '@/features/composer';
import { api } from '@/lib/api/client';

export function HomeComposer({ orgSlug }: { orgSlug: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<ComposerMode>('build');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(prompt: string) {
    if (!prompt) return;
    setBusy(true);
    setError(null);
    try {
      const { app, thread } = await api<{ app: App; thread: Thread }>(`/orgs/${orgSlug}/apps`, {
        method: 'POST',
        body: { prompt, mode },
      });
      stashPendingPrompt(thread.id, prompt);
      router.push(`/org/${orgSlug}/app/${app.slug}?threadId=${thread.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the app');
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-2xl">
      <Composer
        placeholder="Describe the app you want to build"
        busy={busy}
        mode={mode}
        onMode={setMode}
        onSend={create}
        autoFocus
        draftKey="home"
        className="rounded-xl p-2.5"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
