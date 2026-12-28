'use client';

import type { RecordedChunk } from '@zuesly/contracts';
import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { ChatActionsProvider, Message } from '@/features/chat';
import { useReplay } from './use-replay';

const STEP_MS = 30;

/** Scrub a recorded run: the slider is a chunk index, the message is what the chat showed at that chunk. */
export function ReplayPanel({ chunks }: { chunks: RecordedChunk[] }) {
  const [position, setPosition] = useState(chunks.length);
  const [playing, setPlaying] = useState(false);
  const message = useReplay(chunks, position);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setPosition((current) => {
        if (current >= chunks.length) setPlaying(false);
        return Math.min(current + 1, chunks.length);
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, chunks.length]);

  function toggle() {
    if (!playing && position >= chunks.length) setPosition(0);
    setPlaying(!playing);
  }

  return (
    <section
      aria-label="Replay"
      className="flex min-h-0 w-[26rem] max-w-[40%] shrink-0 flex-col border-l border-border-faint"
    >
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border-faint px-3">
        <IconButton label={playing ? 'Pause replay' : 'Play replay'} className="size-6" onClick={toggle}>
          {playing ? <Pause /> : <Play />}
        </IconButton>
        <input
          type="range"
          aria-label="Chunk position"
          min={0}
          max={chunks.length}
          value={position}
          onChange={(event) => setPosition(Number(event.target.value))}
          className="min-w-0 flex-1 accent-(--brand)"
        />
        <span className="w-16 text-right text-[11px] text-muted-foreground tabular-nums">
          {position}/{chunks.length}
        </span>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-4">
        <ChatActionsProvider value={null}>
          {message ? (
            <Message message={message} live={playing} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing rendered yet at this chunk.</p>
          )}
        </ChatActionsProvider>
      </div>
    </section>
  );
}
