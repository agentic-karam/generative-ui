'use client';

import type { RoadmapItem as Item } from '@zuesly/contracts';
import { Bot, Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { useAction } from '@/lib/use-action';

const STATUSES = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
] as const;

type Props = { item: Item; appId: string; editable: boolean };

export function RoadmapItem({ item, appId, editable }: Props) {
  const action = useAction();
  const path = `/apps/${appId}/roadmap/${item.id}`;

  return (
    <li className={cn('flex items-start gap-3 px-3 py-2.5', action.pending && 'opacity-60')}>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'flex items-center gap-1.5 text-sm font-medium',
            item.status === 'done' && 'text-muted-foreground line-through',
          )}
        >
          {item.source === 'agent' && <Bot aria-label="Added by the agent" className="size-3.5 shrink-0 text-brand" />}
          <span className="truncate">{item.title}</span>
        </p>
        {item.description && <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>}
      </div>
      <select
        aria-label={`Status of ${item.title}`}
        value={item.status}
        disabled={!editable || action.pending}
        onChange={(event) => action.run(() => api(path, { method: 'PATCH', body: { status: event.target.value } }))}
        className="h-7 rounded-md border bg-card px-1.5 text-xs"
      >
        {STATUSES.map((status) => (
          <option key={status.value} value={status.value}>
            {status.label}
          </option>
        ))}
      </select>
      {editable && (
        <IconButton
          label={`Delete ${item.title}`}
          disabled={action.pending}
          onClick={() => action.run(() => api(path, { method: 'DELETE' }))}
        >
          <Trash2 />
        </IconButton>
      )}
    </li>
  );
}
