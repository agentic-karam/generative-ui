import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = { error: Error; onRetry: () => void; onDismiss: () => void };

export function ChatError({ error, onRetry, onDismiss }: Props) {
  return (
    <div
      role="alert"
      className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
    >
      <CircleAlert aria-hidden className="size-4 shrink-0 text-destructive" />
      <p className="min-w-0 flex-1 truncate">{error.message || 'The run failed.'}</p>
      <Button size="sm" onClick={onRetry}>
        Try again
      </Button>
      <Button size="sm" variant="ghost" onClick={onDismiss}>
        Dismiss
      </Button>
    </div>
  );
}
