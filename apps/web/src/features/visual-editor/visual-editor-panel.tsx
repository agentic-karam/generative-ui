'use client';

import { MousePointerClick } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useApp } from '@/features/app';
import { SelectionEditor } from './selection-editor';
import { useVisualEdits } from './use-visual-edits';

export function VisualEditorPanel() {
  const { app, role } = useApp();
  const edits = useVisualEdits(app.id);
  const readOnly = role === 'viewer';

  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        <h1 className="flex-1 text-sm font-medium">Visual Editor</h1>
        {edits.count > 0 && (
          <Button size="sm" variant="ghost" disabled={edits.saving} onClick={edits.discard}>
            Discard
          </Button>
        )}
        <Button
          size="sm"
          variant="primary"
          disabled={edits.count === 0 || edits.saving || readOnly}
          onClick={edits.save}
        >
          {edits.saving
            ? 'Saving'
            : edits.count > 0
              ? `Save ${edits.count} change${edits.count === 1 ? '' : 's'}`
              : 'Save'}
        </Button>
      </div>
      {edits.message && (
        <p role="status" className="border-b border-border-faint px-3 py-2 text-xs text-muted-foreground">
          {edits.message}
        </p>
      )}
      {edits.selection ? (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
          <SelectionEditor edits={edits} />
        </div>
      ) : (
        <EmptyState
          icon={<MousePointerClick />}
          title="Click anything in the preview"
          hint="Change its text, colours and spacing here. Nothing is saved until you press Save."
        />
      )}
    </>
  );
}
