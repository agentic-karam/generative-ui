'use client';

import type { RecordedChunk, ZueslyUIMessage, ZueslyUIMessageChunk } from '@zuesly/contracts';
import { readUIMessageStream } from 'ai';
import { useEffect, useState } from 'react';

/**
 * Rebuilds the assistant message as it stood after the first `upTo` chunks,
 * with the same reducer useChat runs (`readUIMessageStream`). Scrubbing is
 * therefore exact: it shows what the UI showed at that chunk.
 */
export function useReplay(chunks: RecordedChunk[], upTo: number): ZueslyUIMessage | null {
  const [message, setMessage] = useState<ZueslyUIMessage | null>(null);

  useEffect(() => {
    let cancelled = false;
    const slice = chunks.slice(0, upTo);
    const stream = new ReadableStream<ZueslyUIMessageChunk>({
      start(controller) {
        for (const { chunk } of slice) controller.enqueue(chunk as ZueslyUIMessageChunk);
        controller.close();
      },
    });

    (async () => {
      let latest: ZueslyUIMessage | null = null;
      try {
        for await (const snapshot of readUIMessageStream<ZueslyUIMessage>({ stream, onError: () => undefined }))
          latest = snapshot;
      } catch {
        // A slice can end mid-part; the last good snapshot is the answer.
      }
      if (!cancelled) setMessage(latest);
    })();

    return () => {
      cancelled = true;
    };
  }, [chunks, upTo]);

  return message;
}
