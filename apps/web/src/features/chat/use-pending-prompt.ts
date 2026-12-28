'use client';

import { useEffect, useRef } from 'react';
import { takePendingPrompt } from './pending-prompt';

/**
 * Sends the prompt the home page stashed for this thread, once.
 * Trap: useChat stops its request when the component unmounts, and React's
 * development double-mount would cancel a send made straight from the effect.
 * The timer is cleared by that first cleanup, so only the second mount sends.
 */
export function usePendingPrompt(threadId: string, send: (text: string) => void) {
  const latestSend = useRef(send);
  latestSend.current = send;

  useEffect(() => {
    const timer = setTimeout(() => {
      const pending = takePendingPrompt(threadId);
      if (pending) latestSend.current(pending);
    }, 0);
    return () => clearTimeout(timer);
  }, [threadId]);
}
