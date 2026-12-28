'use client';

import type { ZueslyUIMessage } from '@zuesly/contracts';
import { ArrowDown } from 'lucide-react';
import { Message } from './message';
import { useStickToBottom } from './use-stick-to-bottom';

type Props = { messages: ZueslyUIMessage[]; streaming: boolean };

export function MessageList({ messages, streaming }: Props) {
  const { ref, pinned, scrollToEnd } = useStickToBottom<HTMLDivElement>();

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={ref} className="scrollbar-thin h-full overflow-y-auto">
        <div role="log" aria-label="Conversation" aria-live="polite" className="flex flex-col gap-5 px-4 pt-4 pb-6">
          {messages.map((message, index) => (
            <Message key={message.id} message={message} live={streaming && index === messages.length - 1} />
          ))}
        </div>
      </div>
      {!pinned && (
        <button
          type="button"
          onClick={() => scrollToEnd('smooth')}
          aria-label="Scroll to latest"
          className="absolute bottom-3 left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded-full glass-strong hover:bg-card-hover"
        >
          <ArrowDown aria-hidden className="size-4" />
        </button>
      )}
    </div>
  );
}
