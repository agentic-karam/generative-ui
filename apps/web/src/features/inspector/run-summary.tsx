import { Badge } from '@/components/ui/badge';
import { formatBytes, formatDuration } from '@/lib/format';
import type { InspectorRun } from './inspector-store';

const TONE = { streaming: 'brand', done: 'success', error: 'danger' } as const;

export function RunSummary({ run }: { run: InspectorRun }) {
  const last = run.events.at(-1);
  return (
    <p className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
      <Badge tone={TONE[run.status]}>{run.status}</Badge>
      <span>{run.chunks} chunks</span>
      <span>{run.events.length} rows</span>
      <span>{formatBytes(run.bytes)}</span>
      {last && <span>{formatDuration(last.at)}</span>}
    </p>
  );
}
