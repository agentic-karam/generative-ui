import { cn } from '@/lib/cn';
import { GROUPS } from './group-style';
import type { EventGroup } from './types';

type Props = { hidden: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void };

export function GroupFilter({ hidden, onToggle }: Props) {
  return (
    <fieldset className="scrollbar-none flex items-center gap-1 overflow-x-auto">
      <legend className="sr-only">Show event kinds</legend>
      {GROUPS.map((group) => (
        <button
          key={group.id}
          type="button"
          aria-pressed={!hidden.has(group.id)}
          onClick={() => onToggle(group.id)}
          className={cn(
            'flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium',
            hidden.has(group.id) ? 'border-transparent text-muted-foreground opacity-60' : 'bg-card',
          )}
        >
          <span aria-hidden className={cn('size-1.5 rounded-full', group.dot)} />
          {group.label}
        </button>
      ))}
    </fieldset>
  );
}
