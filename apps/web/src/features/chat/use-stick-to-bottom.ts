'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const NEAR_BOTTOM_PX = 48;

/**
 * Keeps a scroll container pinned to its end while content grows, until the
 * reader scrolls up; then it leaves them alone and reports `pinned: false`.
 */
export function useStickToBottom<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const pinnedRef = useRef(true);
  const [pinned, setPinned] = useState(true);

  const scrollToEnd = useCallback((behavior: ScrollBehavior = 'instant') => {
    const element = ref.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    const element = ref.current;
    const content = element?.firstElementChild;
    if (!element || !content) return;

    const onScroll = () => {
      const next = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX;
      pinnedRef.current = next;
      setPinned(next);
    };
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) scrollToEnd();
    });

    element.addEventListener('scroll', onScroll, { passive: true });
    observer.observe(content);
    scrollToEnd();
    return () => {
      element.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [scrollToEnd]);

  return { ref, pinned, scrollToEnd };
}
