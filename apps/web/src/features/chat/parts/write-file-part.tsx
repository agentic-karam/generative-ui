'use client';

import type { ZueslyMessagePart } from '@zuesly/contracts';
import { FilePen } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatBytes } from '@/lib/format';
import { ToolCard } from './tool-card';
import { toolStatus } from './tool-status';

type Part = Extract<ZueslyMessagePart, { type: 'tool-writeFile' }>;

/**
 * The file as the model types it. While the part is `input-streaming`,
 * `part.input` is the partial object parsed from the JSON so far, so `content`
 * grows on every delta and the code scrolls like a terminal.
 */
export function WriteFilePart({ part }: { part: Part }) {
  const streaming = part.state === 'input-streaming';
  const path = part.input?.path;
  const content = part.input?.content ?? '';
  const code = useRef<HTMLPreElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: content length is the trigger
  useEffect(() => {
    if (streaming && code.current) code.current.scrollTop = code.current.scrollHeight;
  }, [streaming, content.length]);

  return (
    <ToolCard
      key={streaming ? 'streaming' : 'settled'}
      icon={FilePen}
      status={toolStatus(part.state)}
      title={path ? `${part.state === 'output-available' ? 'Wrote' : 'Writing'} ${path}` : 'Writing a file'}
      detail={content ? formatBytes(content.length) : undefined}
      defaultOpen={streaming}
    >
      {part.state === 'output-error' ? (
        <p className="px-3 py-2 text-xs text-destructive">{part.errorText}</p>
      ) : (
        <pre
          ref={code}
          className="scrollbar-thin max-h-56 overflow-auto bg-muted/40 px-3 py-2 font-mono text-xs leading-5"
        >
          {content}
        </pre>
      )}
    </ToolCard>
  );
}
