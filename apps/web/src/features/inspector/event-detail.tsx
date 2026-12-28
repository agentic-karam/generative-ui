import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { formatBytes } from '@/lib/format';
import type { StreamEvent } from './types';

/** One chunk three ways: what was on the wire, what the SDK did with it, and what the UI rendered. */
export function EventDetail({ event, onClose }: { event: StreamEvent; onClose: () => void }) {
  return (
    <section aria-label="Event detail" className="flex min-h-0 flex-1 flex-col border-border-faint text-xs">
      <header className="flex h-8 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        <code className="font-mono font-medium">{event.type}</code>
        <span className="text-muted-foreground tabular-nums">
          {event.count > 1 ? `${event.count} chunks · ` : ''}
          {formatBytes(event.bytes)}
        </span>
        <span className="flex-1" />
        <IconButton label="Close detail" className="size-6" onClick={onClose}>
          <X />
        </IconButton>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
        <h3 className="font-medium">Effect on the client</h3>
        <p className="mt-0.5 text-muted-foreground">{event.effect}</p>
        {event.partId && (
          <p className="mt-2 text-muted-foreground">
            Part <code className="font-mono text-foreground">{event.partId}</code>
          </p>
        )}
        <h3 className="mt-3 font-medium">{event.count > 1 ? 'First chunk on the wire' : 'On the wire'}</h3>
        <pre className="mt-1 overflow-x-auto rounded-md bg-muted/60 p-2 font-mono text-[11px] leading-4">
          {JSON.stringify(event.raw, null, 2)}
        </pre>
      </div>
    </section>
  );
}
