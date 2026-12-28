'use client';

import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';
import { usePreview, usePreviewStore } from './preview-context';

const LEVEL_CLASS = { log: '', info: 'text-brand', warn: 'text-warning', error: 'text-destructive' } as const;

export function ConsoleDrawer() {
  const [open, setOpen] = useState(false);
  const entries = usePreview((s) => s.console);
  const store = usePreviewStore();
  const errors = entries.filter((e) => e.level === 'error').length;

  return (
    <section aria-label="Preview console" className="shrink-0 border-t border-border-faint">
      <div className="flex h-8 items-center gap-2 px-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex flex-1 items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {open ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronUp aria-hidden className="size-3.5" />}
          Console
          <span className="tabular-nums">{entries.length}</span>
          {errors > 0 && <span className="text-destructive tabular-nums">{errors} errors</span>}
        </button>
        {open && (
          <IconButton label="Clear console" className="size-6" onClick={store.clearConsole}>
            <Trash2 />
          </IconButton>
        )}
      </div>
      {open && (
        <ol className="scrollbar-thin h-40 overflow-y-auto border-t border-border-faint px-3 py-1.5 font-mono text-xs">
          {entries.length === 0 && <li className="text-muted-foreground">Nothing logged yet.</li>}
          {entries.map((entry) => (
            <li
              key={entry.id}
              className={cn(
                'border-b border-border-faint py-0.5 break-all whitespace-pre-wrap',
                LEVEL_CLASS[entry.level],
              )}
            >
              {entry.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
