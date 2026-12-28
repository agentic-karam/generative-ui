'use client';

import type { ZueslyMessagePart } from '@zuesly/contracts';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useChatActions } from '../chat-context';
import { ToolCard } from './tool-card';
import { toolStatus } from './tool-status';

type Part = Extract<ZueslyMessagePart, { type: 'tool-deleteFile' }>;

const TITLE = {
  done: 'Deleted',
  denied: 'Kept',
  error: 'Could not delete',
  waiting: 'Delete',
  running: 'Deleting',
} as const;

/**
 * A tool the server will not run until the owner agrees. The part arrives in
 * `approval-requested`; the answer goes back with `addToolApprovalResponse`
 * and the server executes (or skips) the call on the next request.
 */
export function DeleteFilePart({ part }: { part: Part }) {
  const actions = useChatActions();
  const status = toolStatus(part.state);
  const path = part.input?.path ?? 'a file';

  if (part.state !== 'approval-requested') {
    return <ToolCard icon={Trash2} status={status} title={`${TITLE[status]} ${path}`} />;
  }

  const respond = (approved: boolean) => actions?.addToolApprovalResponse({ id: part.approval.id, approved });
  return (
    <div className="rounded-lg border border-warning/40 bg-warning/5 p-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Trash2 aria-hidden className="size-4 text-warning" />
        Delete {path}?
      </p>
      <p className="mt-1 pl-6 text-xs text-muted-foreground">
        The file stays in earlier versions, so you can restore it.
      </p>
      <div className="mt-2.5 flex gap-1.5 pl-6">
        <Button size="sm" variant="danger" disabled={!actions} onClick={() => respond(true)}>
          Delete file
        </Button>
        <Button size="sm" disabled={!actions} onClick={() => respond(false)}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
