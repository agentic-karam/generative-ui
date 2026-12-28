'use client';

import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChatActionsProvider, Message } from '@/features/chat';
import { useReplay } from '@/features/replay';
import { cn } from '@/lib/cn';
import { DEMO_STREAM } from './demo-stream';

const STEP_MS = 60;

/** The wire on the left, the UI it produces on the right, one chunk at a time. */
export function StreamPlayground() {
  const [position, setPosition] = useState(DEMO_STREAM.length);
  const [playing, setPlaying] = useState(false);
  const message = useReplay(DEMO_STREAM, position);
  const wire = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setPosition((current) => Math.min(current + 1, DEMO_STREAM.length)), STEP_MS);
    return () => clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (position >= DEMO_STREAM.length) setPlaying(false);
    wire.current?.scrollTo({ top: wire.current.scrollHeight });
  }, [position]);

  function play() {
    if (position >= DEMO_STREAM.length) setPosition(0);
    setPlaying(true);
  }

  return (
    <div className="overflow-hidden rounded-xl glass">
      <div className="flex h-11 items-center gap-2 border-b border-border-faint px-3">
        <Button size="sm" variant="primary" onClick={playing ? () => setPlaying(false) : play}>
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          {playing ? 'Pause' : 'Play stream'}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setPosition(0)}>
          <RotateCcw aria-hidden /> Reset
        </Button>
        <input
          type="range"
          aria-label="Chunk position"
          min={0}
          max={DEMO_STREAM.length}
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          className="min-w-0 flex-1 accent-(--brand)"
        />
        <span className="w-14 text-right text-xs text-muted-foreground tabular-nums">
          {position}/{DEMO_STREAM.length}
        </span>
      </div>
      <div className="grid h-80 grid-cols-2 divide-x divide-border-faint">
        <ol
          ref={wire}
          aria-label="Chunks on the wire"
          className="scrollbar-thin overflow-y-auto p-2 font-mono text-[11px] leading-5"
        >
          {DEMO_STREAM.slice(0, position).map(({ seq, chunk }) => (
            <li key={seq} className={cn('truncate px-1', seq === position - 1 && 'rounded-sm bg-brand-soft')}>
              <span className="text-muted-foreground">data: </span>
              {JSON.stringify(chunk)}
            </li>
          ))}
        </ol>
        <div className="scrollbar-thin overflow-y-auto p-4">
          <ChatActionsProvider value={null}>
            {message && <Message message={message} live={position < DEMO_STREAM.length} />}
          </ChatActionsProvider>
        </div>
      </div>
    </div>
  );
}
