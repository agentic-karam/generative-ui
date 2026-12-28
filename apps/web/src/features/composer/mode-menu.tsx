'use client';

import { ChevronDown, Hammer, NotebookPen } from 'lucide-react';
import { Menu } from '@/components/ui/menu';
import { MenuItem } from '@/components/ui/menu-item';

export type ComposerMode = 'build' | 'plan';

const MODES = {
  build: { label: 'Build', icon: Hammer, hint: 'The agent edits files and saves a version.' },
  plan: { label: 'Plan', icon: NotebookPen, hint: 'Read-only. The agent plans and updates the roadmap.' },
} as const;

export function ModeMenu({ mode, onMode }: { mode: ComposerMode; onMode: (mode: ComposerMode) => void }) {
  const Icon = MODES[mode].icon;
  return (
    <Menu
      trigger={
        <button
          type="button"
          aria-label={`Mode: ${MODES[mode].label}`}
          className="flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Icon aria-hidden className="size-3.5" />
          {MODES[mode].label}
          <ChevronDown aria-hidden className="size-3" />
        </button>
      }
    >
      {(Object.keys(MODES) as ComposerMode[]).map((name) => (
        <MenuItem key={name} selected={name === mode} hint={MODES[name].hint} onSelect={() => onMode(name)}>
          {MODES[name].label}
        </MenuItem>
      ))}
    </Menu>
  );
}
