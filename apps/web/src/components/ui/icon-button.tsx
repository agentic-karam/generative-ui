import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Tooltip } from './tooltip';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  /** The accessible name, also shown as the tooltip: an icon alone tells a screen reader nothing. */
  label: string;
  children: ReactNode;
  active?: boolean;
};

export function IconButton({ label, children, active, className, type = 'button', ...props }: Props) {
  return (
    <Tooltip label={label}>
      <button
        type={type}
        aria-label={label}
        aria-pressed={active}
        className={cn(
          'inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 [&_svg]:size-4',
          active && 'bg-muted text-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}
