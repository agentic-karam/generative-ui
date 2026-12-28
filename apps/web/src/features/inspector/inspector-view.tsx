'use client';

import { Activity } from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { EventDetail } from './event-detail';
import { EventList } from './event-list';
import { GroupFilter } from './group-filter';
import { RunSummary } from './run-summary';
import { useInspectorView } from './use-inspector-view';

type Props = { layout: 'stacked' | 'side'; pinnedRunId?: string; actions?: ReactNode; emptyHint: string };

/** The actions history: every chunk of a run in order, what kind it is and what it did. */
export function InspectorView({ layout, pinnedRunId, actions, emptyHint }: Props) {
  const view = useInspectorView(pinnedRunId);
  const { run } = view;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        {!pinnedRunId && view.runs.length > 0 && (
          <select
            aria-label="Run"
            value={run?.id ?? ''}
            onChange={(event) => view.selectRun(event.target.value)}
            className="h-6 rounded-md border bg-card px-1 text-xs font-medium"
          >
            {view.runs.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </select>
        )}
        {run && <RunSummary run={run} />}
        <span className="flex-1" />
        {actions}
      </div>
      {run ? (
        <>
          <div className="shrink-0 border-b border-border-faint px-3 py-1.5">
            <GroupFilter hidden={view.hidden} onToggle={view.toggleGroup} />
          </div>
          <div className={cn('flex min-h-0 flex-1', layout === 'stacked' ? 'flex-col' : 'flex-row')}>
            <EventList
              events={view.events}
              selectedSeq={view.selectedSeq}
              onSelect={view.setSelectedSeq}
              follow={run.status === 'streaming'}
            />
            {view.selected && (
              <div
                className={cn(
                  'flex min-h-0',
                  layout === 'stacked' ? 'h-1/2 border-t' : 'w-[26rem] max-w-[45%] border-l',
                  'border-border-faint',
                )}
              >
                <EventDetail event={view.selected} onClose={() => view.setSelectedSeq(null)} />
              </div>
            )}
          </div>
        </>
      ) : (
        <EmptyState icon={<Activity />} title="No stream yet" hint={emptyHint} />
      )}
    </div>
  );
}
