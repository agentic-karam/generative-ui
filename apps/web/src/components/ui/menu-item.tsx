'use client';

import { Menu as Base } from '@base-ui/react/menu';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ItemProps = { children: ReactNode; onSelect?: () => void; selected?: boolean; hint?: string; disabled?: boolean };

export function MenuItem({ children, onSelect, selected, hint, disabled }: ItemProps) {
  return (
    <Base.Item
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        'flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-muted [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0',
        selected && 'font-medium',
      )}
    >
      <span className="flex-1 [&>svg]:mr-2 [&>svg]:inline-block [&>svg]:align-[-3px]">
        {children}
        {hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {selected && <span className="text-brand">●</span>}
    </Base.Item>
  );
}
