'use client';

import type { ZueslyUIMessage } from '@zuesly/contracts';
import type { FileUIPart } from 'ai';
import { Activity } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { useApp } from '@/features/app';
import { Composer } from '@/features/composer';
import { InspectorDrawer } from '@/features/inspector';
import { ChatActionsProvider } from './chat-context';
import { ChatError } from './chat-error';
import { EmptyChat } from './empty-chat';
import { MessageList } from './message-list';
import { PhaseIndicator } from './phase-indicator';
import { ThreadTabs } from './thread-tabs';
import { usePendingPrompt } from './use-pending-prompt';
import { useZueslyChat } from './use-zuesly-chat';

type Props = { threadId: string; initialMessages: ZueslyUIMessage[]; resume: boolean };

export function ChatPanel({ threadId, initialMessages, resume }: Props) {
  const { role } = useApp();
  const chat = useZueslyChat({ threadId, initialMessages, resume });
  const [inspecting, setInspecting] = useState(false);
  const send = (text: string, files: FileUIPart[] = []) => void chat.sendMessage({ text, files });
  usePendingPrompt(threadId, send);

  return (
    <ChatActionsProvider value={chat}>
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border-faint px-2">
        <ThreadTabs activeId={threadId} />
        <IconButton label="Stream inspector" active={inspecting} onClick={() => setInspecting(!inspecting)}>
          <Activity />
        </IconButton>
      </div>
      {chat.messages.length === 0 ? (
        <EmptyChat onPick={send} />
      ) : (
        <MessageList messages={chat.messages} streaming={chat.busy} />
      )}
      {chat.error && <ChatError error={chat.error} onDismiss={chat.clearError} onRetry={() => chat.regenerate()} />}
      <PhaseIndicator phase={chat.phase} queued={chat.experimental_queuedMessages?.length ?? 0} />
      {role !== 'viewer' && (
        <div className="shrink-0 px-3 pb-3">
          <Composer
            placeholder="Describe a change, or ask a question"
            busy={chat.busy}
            mode={chat.mode}
            onMode={chat.setMode}
            onSend={send}
            onStop={chat.stop}
            draftKey={`thread:${threadId}`}
          />
        </div>
      )}
      {inspecting && <InspectorDrawer onClose={() => setInspecting(false)} />}
    </ChatActionsProvider>
  );
}
