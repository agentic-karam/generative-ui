'use client';

import type { AccessEntry } from '@zuesly/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/use-action';

type Props = { entry: AccessEntry; appId: string; canManage: boolean };

export function AccessRow({ entry, appId, canManage }: Props) {
  const action = useAction();
  return (
    <li className="flex h-12 items-center gap-3 px-3 text-sm">
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase"
      >
        {entry.email.slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1 truncate">{entry.email}</span>
      {entry.status === 'invited' && <Badge tone="warning">Invited</Badge>}
      <span className="w-14 text-xs text-muted-foreground capitalize">{entry.role}</span>
      {canManage && entry.role !== 'owner' ? (
        <Button
          size="sm"
          variant="ghost"
          disabled={action.pending}
          onClick={() => action.run(() => api(`/apps/${appId}/access/${entry.id}`, { method: 'DELETE' }))}
        >
          Remove
        </Button>
      ) : (
        <span className="w-16" />
      )}
    </li>
  );
}
