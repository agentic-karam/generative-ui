'use client';

import type { ZueslyMessagePart } from '@zuesly/contracts';
import { FileSearch, FolderTree, ListChecks } from 'lucide-react';
import { ToolCard } from './tool-card';
import { toolStatus } from './tool-status';

type Part = Extract<ZueslyMessagePart, { type: 'tool-readFile' | 'tool-listFiles' | 'tool-updateRoadmap' }>;

const STATUS_LABEL = { planned: 'Planned', in_progress: 'In progress', done: 'Done' } as const;

function describe(part: Part) {
  const done = part.state === 'output-available';
  if (part.type === 'tool-readFile') {
    return { icon: FileSearch, title: `${done ? 'Read' : 'Reading'} ${part.input?.path ?? 'a file'}` };
  }
  if (part.type === 'tool-listFiles') {
    return { icon: FolderTree, title: done ? `Listed ${part.output.files.length} files` : 'Listing files' };
  }
  return { icon: ListChecks, title: done ? `Updated the roadmap (${part.output.count})` : 'Updating the roadmap' };
}

/** Tools that need one line: what was read, listed or planned. The roadmap one opens to its items. */
export function SimpleToolPart({ part }: { part: Part }) {
  const { icon, title } = describe(part);
  const items = part.type === 'tool-updateRoadmap' ? part.input?.items : undefined;

  return (
    <ToolCard icon={icon} title={title} status={toolStatus(part.state)}>
      {part.state === 'output-error' ? (
        <p className="px-3 py-2 text-xs text-destructive">{part.errorText}</p>
      ) : items?.length ? (
        <ul className="flex flex-col gap-1 px-3 py-2 text-xs">
          {items.map((item) =>
            item?.title ? (
              <li key={item.title} className="flex justify-between gap-3">
                <span className="truncate">{item.title}</span>
                <span className="shrink-0 text-muted-foreground">{item.status ? STATUS_LABEL[item.status] : ''}</span>
              </li>
            ) : null,
          )}
        </ul>
      ) : undefined}
    </ToolCard>
  );
}
