'use client';

import type { RecordedChunk, Run } from '@zuesly/contracts';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/format';
import { inspectorStore } from './inspector-store';

const TONE = { running: 'brand', completed: 'success', stopped: 'warning', failed: 'danger' } as const;

type Props = {
  runs: (Run & { threadTitle: string })[];
  activeId: string | null;
  onLoaded: (run: Run, chunks: RecordedChunk[]) => void;
};

export function RunHistory({ runs, activeId, onLoaded }: Props) {
  const [loading, setLoading] = useState<string | null>(null);

  async function open(run: Run) {
    setLoading(run.id);
    const { chunks } = await api<{ chunks: RecordedChunk[] }>(`/threads/${run.threadId}/runs/${run.id}/chunks`);
    const origin = chunks[0]?.at ?? 0;
    inspectorStore.loadRecorded(
      run.id,
      `Recorded ${run.id.slice(-6)}`,
      chunks.map(({ at, chunk }) => ({ at: at - origin, chunk })),
    );
    onLoaded(run, chunks);
    setLoading(null);
  }

  return (
    <nav
      aria-label="Recorded runs"
      className="scrollbar-thin w-64 shrink-0 overflow-y-auto border-r border-border-faint p-2"
    >
      <p className="px-2 pb-1 text-xs font-medium text-foreground/70">Recorded runs</p>
      {runs.length === 0 && (
        <p className="px-2 text-xs text-muted-foreground">Runs appear here once the agent has answered.</p>
      )}
      <ul className="flex flex-col gap-0.5">
        {runs.map((run) => (
          <li key={run.id}>
            <button
              type="button"
              aria-current={run.id === activeId}
              disabled={loading !== null}
              onClick={() => open(run)}
              className={cn(
                'flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-muted',
                run.id === activeId && 'bg-muted',
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <span className="min-w-0 flex-1 truncate">{run.threadTitle}</span>
                <Badge tone={TONE[run.status]}>{run.status}</Badge>
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {run.chunkCount} chunks · {run.model} · {timeAgo(run.startedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
