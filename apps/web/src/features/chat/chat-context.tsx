'use client';

import { createContext, type ReactNode, use } from 'react';
import type { ZueslyChat } from './use-zuesly-chat';

type Actions = Pick<ZueslyChat, 'addToolOutput' | 'addToolApprovalResponse' | 'regenerate' | 'busy'>;

/** The few chat actions a generative component may call. Null in the gallery and the replay, where parts are inert. */
const ChatActionsContext = createContext<Actions | null>(null);

export function ChatActionsProvider({ value, children }: { value: Actions | null; children: ReactNode }) {
  return <ChatActionsContext value={value}>{children}</ChatActionsContext>;
}

export function useChatActions(): Actions | null {
  return use(ChatActionsContext);
}
