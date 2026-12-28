'use client';

import type { ZueslyUIMessage } from '@zuesly/contracts';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { formatDuration } from '@/lib/format';
import { useChatActions } from './chat-context';

/** The footer under a finished assistant message, fed entirely by `message.metadata` chunks. */
export function MessageMeta({ message }: { message: ZueslyUIMessage }) {
  const actions = useChatActions();
  const [copied, setCopied] = useState(false);
  const meta = message.metadata;
  const text = message.parts.map((part) => (part.type === 'text' ? part.text : '')).join('\n\n');

  const facts = [
    meta?.model,
    meta?.startedAt && meta.finishedAt ? formatDuration(meta.finishedAt - meta.startedAt) : null,
    meta?.startedAt && meta.firstTokenAt ? `first token ${formatDuration(meta.firstTokenAt - meta.startedAt)}` : null,
    meta?.totalTokens ? `${meta.totalTokens.toLocaleString()} tokens` : null,
    meta?.finishReason && meta.finishReason !== 'stop' ? meta.finishReason : null,
  ].filter(Boolean);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <footer className="flex items-center gap-1 text-xs text-muted-foreground">
      <IconButton label={copied ? 'Copied' : 'Copy reply'} className="size-6" onClick={copy}>
        {copied ? <Check /> : <Copy />}
      </IconButton>
      {actions && (
        <IconButton
          label="Regenerate"
          className="size-6"
          disabled={actions.busy}
          onClick={() => actions.regenerate({ messageId: message.id })}
        >
          <RotateCcw />
        </IconButton>
      )}
      <span className="ml-1 truncate tabular-nums">{facts.join(' · ')}</span>
    </footer>
  );
}
