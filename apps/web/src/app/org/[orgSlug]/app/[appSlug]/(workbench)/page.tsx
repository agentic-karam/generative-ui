import type { Thread, ZueslyUIMessage } from '@zuesly/contracts';
import type { Metadata } from 'next';
import { ChatPanel } from '@/features/chat/chat-panel';
import { NoThread } from '@/features/chat/no-thread';
import { serverApi } from '@/lib/api/server';
import { getAppShell } from '@/lib/data';

export const metadata: Metadata = { title: 'AI Editor' };

type Props = { params: Promise<{ orgSlug: string; appSlug: string }>; searchParams: Promise<{ threadId?: string }> };

export default async function AiEditorPage({ params, searchParams }: Props) {
  const [{ orgSlug, appSlug }, { threadId }] = await Promise.all([params, searchParams]);
  const { threads } = await getAppShell(orgSlug, appSlug);
  const selected = threads.find((thread) => thread.id === threadId) ?? threads[0];
  if (!selected) return <NoThread />;

  // The history is in the HTML: the conversation paints with the page, before any client fetch.
  const { thread, messages } = await serverApi<{ thread: Thread; messages: ZueslyUIMessage[] }>(
    `/threads/${selected.id}`,
  );
  return (
    <ChatPanel key={thread.id} threadId={thread.id} initialMessages={messages} resume={thread.activeRunId !== null} />
  );
}
