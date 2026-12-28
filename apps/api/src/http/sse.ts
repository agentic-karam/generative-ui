import { UI_MESSAGE_STREAM_HEADERS } from 'ai';
import { tailRun } from '../services/run-log.ts';

const encoder = new TextEncoder();

/**
 * Serves a run as the AI SDK's UI message stream: one `data:` frame per chunk
 * and `[DONE]` at the end. When the client goes away only this tail stops; the
 * run keeps writing to its log.
 */
export function runStreamResponse(runId: string): Response {
  const abort = new AbortController();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of tailRun(runId, abort.signal)) {
          controller.enqueue(encoder.encode(event.type === 'chunk' ? `data: ${event.json}\n\n` : ': keepalive\n\n'));
        }
        if (!abort.signal.aborted) controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (error) {
        if (!abort.signal.aborted) controller.error(error);
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(body, {
    headers: { ...UI_MESSAGE_STREAM_HEADERS, 'x-zuesly-run-id': runId, 'x-accel-buffering': 'no' },
  });
}
