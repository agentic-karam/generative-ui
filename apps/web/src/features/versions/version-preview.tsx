'use client';

import { useQuery } from '@tanstack/react-query';
import type { Version } from '@zuesly/contracts';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/use-action';

type Props = { appId: string; version: Version; isHead: boolean; canRestore: boolean; previewOrigin: string };

/** Each version gets its own signed token, so the frame can only ever read that snapshot. */
export function VersionPreview({ appId, version, isHead, canRestore, previewOrigin }: Props) {
  const action = useAction();
  const token = useQuery({
    queryKey: ['version-preview-token', appId, version.number],
    queryFn: () => api<{ previewToken: string }>(`/apps/${appId}/versions/${version.number}/preview-token`),
    staleTime: 60 * 60 * 1000,
  });

  return (
    <section aria-label={`Version ${version.number}`} className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">
          Version {version.number} · <span className="font-normal text-muted-foreground">{version.label}</span>
        </h2>
        {action.error && <span className="text-xs text-destructive">{action.error}</span>}
        {canRestore && !isHead && (
          <Button
            size="sm"
            variant="primary"
            disabled={action.pending}
            onClick={() => action.run(() => api(`/apps/${appId}/versions/${version.id}/restore`, { method: 'POST' }))}
          >
            <RotateCcw aria-hidden /> Restore this version
          </Button>
        )}
      </div>
      {token.data ? (
        <iframe
          key={version.id}
          title={`Preview of version ${version.number}`}
          sandbox="allow-scripts allow-forms"
          src={`${previewOrigin}/preview/${token.data.previewToken}/index.html`}
          className="min-h-0 flex-1 bg-preview-canvas"
        />
      ) : (
        <Skeleton className="m-4 flex-1" />
      )}
    </section>
  );
}
