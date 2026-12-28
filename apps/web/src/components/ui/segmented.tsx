'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Option<T extends string> = { value: T; label: ReactNode };

type Props<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
};

export function Segmented<T extends string>({ value, options, onChange, label, className }: Props<T>) {
  return (
    <fieldset aria-label={label} className={cn('inline-flex rounded-md bg-muted p-0.5', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'inline-flex h-6 flex-1 items-center justify-center gap-1.5 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors [&_svg]:size-3.5',
            option.value === value && 'bg-card text-foreground shadow-xs',
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
