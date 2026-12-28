'use client';

import { Ban, Check, ChevronRight, CircleAlert, Hand, type LucideIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/cn';
import type { ToolStatus } from './tool-status';

type Props = {
  icon: LucideIcon;
  title: ReactNode;
  status: ToolStatus;
  detail?: ReactNode;
  /** The expandable body. Without it the card is a single row. */
  children?: ReactNode;
  defaultOpen?: boolean;
};

const STATUS_ICON = {
  running: <Spinner className="size-3.5" />,
  waiting: <Hand aria-label="Waiting for you" className="size-3.5 text-warning" />,
  done: <Check aria-label="Done" className="size-3.5 text-success" />,
  error: <CircleAlert aria-label="Failed" className="size-3.5 text-destructive" />,
  denied: <Ban aria-label="Denied" className="size-3.5 text-muted-foreground" />,
};

/** The shell every tool part renders in: one row that says what the agent did, opening to the detail. */
export function ToolCard({ icon: Icon, title, status, detail, children, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const Row = children ? 'button' : 'div';

  return (
    <div className="overflow-hidden rounded-lg glass-chip">
      <Row
        {...(children ? { type: 'button' as const, 'aria-expanded': open, onClick: () => setOpen(!open) } : {})}
        className={cn(
          'flex h-9 w-full items-center gap-2 px-2.5 text-left text-[13px]',
          children && 'hover:bg-muted/60',
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn('min-w-0 flex-1 truncate font-medium', status === 'running' && 'text-shimmer')}>
          {title}
        </span>
        {detail && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{detail}</span>}
        {STATUS_ICON[status]}
        {children && (
          <ChevronRight
            aria-hidden
            className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-90')}
          />
        )}
      </Row>
      {children && open && <div className="border-t border-border-faint">{children}</div>}
    </div>
  );
}
