'use client';

import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import { formatBytes } from '@/lib/format';
import { useAction } from '@/lib/use-action';

type Props = { appId: string; path: string; content: string; html: string; editable: boolean };

/** Reads as server-highlighted HTML; editing swaps in a plain textarea and saves a manual version. */
export function CodePane({ appId, path, content, html, editable }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const action = useAction();

  function save() {
    action.run(async () => {
      await api(`/apps/${appId}/files/content`, { method: 'PUT', body: { path, content: draft } });
      setDraft(null);
    });
  }

  return (
    <section aria-label={path} className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        <h2 className="font-mono text-xs font-medium">{path}</h2>
        <span className="flex-1 text-xs text-muted-foreground tabular-nums">{formatBytes(content.length)}</span>
        {action.error && <span className="text-xs text-destructive">{action.error}</span>}
        {draft === null ? (
          editable && (
            <Button size="sm" onClick={() => setDraft(content)}>
              <Pencil aria-hidden /> Edit
            </Button>
          )
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" disabled={action.pending || draft === content} onClick={save}>
              Save version
            </Button>
          </>
        )}
      </div>
      {draft === null ? (
        <div
          className="code-view scrollbar-thin min-h-0 flex-1 overflow-auto p-4 text-[13px] leading-5"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: shiki escapes the source; this is its output
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <textarea
          aria-label={`Edit ${path}`}
          spellCheck={false}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          className="scrollbar-thin min-h-0 flex-1 resize-none bg-card p-4 font-mono text-[13px] leading-5 outline-none"
        />
      )}
    </section>
  );
}
