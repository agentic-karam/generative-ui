'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useRef } from 'react';
import { EventRow } from './event-row';
import type { StreamEvent } from './types';

const ROW_HEIGHT = 28;

type Props = { events: StreamEvent[]; selectedSeq: number | null; onSelect: (seq: number) => void; follow: boolean };

/** Only the rows in view exist in the DOM, so a run of thousands of chunks scrolls like one of ten. */
export function EventList({ events, selectedSeq, onSelect, follow }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  useEffect(() => {
    if (follow && selectedSeq === null && events.length > 0) virtualizer.scrollToIndex(events.length - 1);
  }, [follow, selectedSeq, events.length, virtualizer]);

  return (
    <div ref={scroller} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
      <ul aria-label="Stream events" className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const event = events[item.index];
          if (!event) return null;
          return (
            <li key={event.seq} className="absolute inset-x-0" style={{ top: item.start, height: ROW_HEIGHT }}>
              <EventRow event={event} selected={event.seq === selectedSeq} onSelect={onSelect} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
