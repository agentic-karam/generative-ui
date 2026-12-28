import { cn } from '@/lib/cn';
import { GROUP_DOT } from './group-style';
import type { StreamEvent } from './types';

type Props = { event: StreamEvent; selected: boolean; onSelect: (seq: number) => void };

export function EventRow({ event, selected, onSelect }: Props) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(event.seq)}
      className={cn(
        'flex h-7 w-full items-center gap-2 px-3 text-left font-mono text-[11px] hover:bg-muted/70',
        selected && 'bg-brand-soft',
      )}
    >
      <span className="w-12 shrink-0 text-right text-muted-foreground tabular-nums">{event.at.toFixed(0)}ms</span>
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', GROUP_DOT[event.group])} />
      <span className="w-40 shrink-0 truncate font-sans text-xs font-medium">{event.label}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{event.preview}</span>
      {event.count > 1 && <span className="shrink-0 rounded-sm bg-muted px-1 tabular-nums">×{event.count}</span>}
    </button>
  );
}
