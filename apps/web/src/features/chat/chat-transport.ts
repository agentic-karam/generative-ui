import type { ZueslyUIMessage } from '@zuesly/contracts';
import { DefaultChatTransport } from 'ai';
import type { RunSource } from '@/features/inspector';
import { inspectorStore } from '@/features/inspector';

export type ChatMode = 'build' | 'plan';

let counter = 0;

/**
 * `fetch` for the chat transport. The response body is tee'd: one branch goes
 * back to useChat untouched, the other to the stream inspector's worker.
 */
async function recordingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, init);
  if (!response.ok || !response.body || response.status === 204) return response;

  const source: RunSource = init?.method === 'POST' ? 'live' : 'resumed';
  const [forChat, forInspector] = response.body.tee();
  const label = `${source === 'live' ? 'Run' : 'Resumed run'} ${++counter}`;
  void inspectorStore.recordStream(`${source}-${Date.now()}-${counter}`, label, source, forInspector);
  return new Response(forChat, { status: response.status, statusText: response.statusText, headers: response.headers });
}

/**
 * The server owns the history, so a request carries only what is new: the
 * last message (the owner's, or the assistant message a tool answer was added
 * to). `getMode` is read at send time so automatic follow-ups keep the mode.
 */
export function createChatTransport(getMode: () => ChatMode) {
  return new DefaultChatTransport<ZueslyUIMessage>({
    api: '/api/chat',
    fetch: recordingFetch,
    prepareSendMessagesRequest: ({ id, messages, trigger, messageId }) => ({
      body: {
        id,
        trigger,
        messageId,
        mode: getMode(),
        message: trigger === 'submit-message' ? messages.at(-1) : undefined,
      },
    }),
    prepareReconnectToStreamRequest: ({ id }) => ({ api: `/api/chat/${id}/stream` }),
  });
}
