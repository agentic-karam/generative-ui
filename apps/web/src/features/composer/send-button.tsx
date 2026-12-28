import { ArrowUp, Square } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';

type Props = { busy: boolean; canSend: boolean; onSend: () => void; onStop?: () => void };

/** One button, two jobs: while a run is live and there is nothing typed, it stops the run. */
export function SendButton({ busy, canSend, onSend, onStop }: Props) {
  const stopping = busy && !canSend && onStop !== undefined;
  const label = stopping ? 'Stop' : busy ? 'Queue message' : 'Send';
  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={!stopping && !canSend}
        onClick={stopping ? onStop : onSend}
        className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-30"
      >
        {stopping ? (
          <Square aria-hidden className="size-3.5 fill-current" />
        ) : (
          <ArrowUp aria-hidden className="size-4" />
        )}
      </button>
    </Tooltip>
  );
}
