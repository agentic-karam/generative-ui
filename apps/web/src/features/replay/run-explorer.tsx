'use client';

import type { RecordedChunk, Run } from '@zuesly/contracts';
import { useState } from 'react';
import { InspectorView, RunHistory } from '@/features/inspector';
import { ReplayPanel } from './replay-panel';

type Loaded = { run: Run; chunks: RecordedChunk[] };

export function RunExplorer({ runs }: { runs: (Run & { threadTitle: string })[] }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  return (
    <div className="flex min-h-0 flex-1">
      <RunHistory
        runs={runs}
        activeId={loaded?.run.id ?? null}
        onLoaded={(run, chunks) => setLoaded({ run, chunks })}
      />
      <InspectorView
        layout="side"
        pinnedRunId={loaded?.run.id}
        emptyHint="Pick a recorded run to see every chunk the server sent, or open the inspector in the AI Editor to watch one live."
      />
      {loaded && <ReplayPanel key={loaded.run.id} chunks={loaded.chunks} />}
    </div>
  );
}
