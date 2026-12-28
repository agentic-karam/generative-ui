import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Spinner({ className }: { className?: string }) {
  return (
    <LoaderCircle
      role="status"
      aria-label="Working"
      className={cn('size-4 animate-spin text-muted-foreground', className)}
    />
  );
}
