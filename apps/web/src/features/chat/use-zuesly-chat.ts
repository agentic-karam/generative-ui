'use client';

import { useChat } from '@ai-sdk/react';
import type { AgentPhase, ZueslyUIMessage } from '@zuesly/contracts';
import { lastAssistantMessageIsCompleteWithApprovalResponses, lastAssistantMessageIsCompleteWithToolCalls } from 'ai';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { usePreviewStore } from '@/features/preview';
import { api } from '@/lib/api/client';
import { type ChatMode, createChatTransport } from './chat-transport';

type Options = { threadId: string; initialMessages: ZueslyUIMessage[]; resume: boolean };
type Phase = { phase: AgentPhase; label?: string } | null;

/** Everything the chat panel needs from the AI SDK, wired to Zuesly's api, preview and inspector. */
export function useZueslyChat({ threadId, initialMessages, resume }: Options) {
  const preview = usePreviewStore();
  const router = useRouter();
  const [mode, setMode] = useState<ChatMode>('build');
  const [phase, setPhase] = useState<Phase>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [transport] = useState(() => createChatTransport(() => modeRef.current));

  const chat = useChat<ZueslyUIMessage>({
    id: threadId,
    messages: initialMessages,
    transport,
    resume,
    // Streams arrive faster than a person reads; 50ms keeps rendering to about 20 commits a second.
    throttle: 50,
    experimental_queue: true,
    sendAutomaticallyWhen: (state) =>
      lastAssistantMessageIsCompleteWithToolCalls(state) || lastAssistantMessageIsCompleteWithApprovalResponses(state),
    // Transient parts land here and nowhere else: they drive the UI but are never part of a message.
    onData: (part) => {
      if (part.type === 'data-agent-phase') setPhase(part.data);
      if (part.type === 'data-preview-refresh') preview.reload();
    },
    onFinish: () => {
      setPhase(null);
      // Titles, versions and the roadmap changed on the server; let the Server Components re-read them.
      router.refresh();
    },
    onError: () => setPhase(null),
  });

  /** Trap: `chat.stop()` only drops this tab's connection. The run lives on the server, so tell it to stop too. */
  async function stop() {
    await api(`/chat/${threadId}/stop`, { method: 'POST' }).catch(() => undefined);
    await chat.stop();
    setPhase(null);
  }

  const busy = chat.status === 'submitted' || chat.status === 'streaming';
  return { ...chat, stop, busy, mode, setMode, phase: busy ? phase : null };
}

export type ZueslyChat = ReturnType<typeof useZueslyChat>;
