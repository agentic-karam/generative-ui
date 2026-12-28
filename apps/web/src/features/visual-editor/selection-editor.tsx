'use client';

import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { StyleFields } from './style-fields';
import type { VisualEdits } from './use-visual-edits';

export function SelectionEditor({ edits }: { edits: VisualEdits }) {
  const { selection, current } = edits;
  if (!selection) return null;
  const styles = { ...selection.styles, ...current?.styles };
  const text = current?.text ?? selection.text;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <code className="rounded-sm bg-brand-soft px-1.5 py-0.5 font-mono text-xs text-brand">
          &lt;{selection.tag}&gt;
        </code>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{selection.file}</span>
        <IconButton label="Deselect" className="size-6" onClick={edits.deselect}>
          <X />
        </IconButton>
      </div>
      {text !== null && (
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Text
          <textarea
            rows={2}
            value={text}
            onChange={(event) => edits.change({ text: event.target.value })}
            className="rounded-md border bg-card px-2 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring"
          />
        </label>
      )}
      <StyleFields edits={edits} styles={styles} />
    </div>
  );
}
