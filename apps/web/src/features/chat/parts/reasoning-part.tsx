'use client';

import { Brain, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';

type Props = { text: string; streaming: boolean };

/** Open while the model is thinking, folded to "Thought" once it is done, as the owner rarely reads it twice. */
export function ReasoningPart({ text, streaming }: Props) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? streaming;

  return (
    <div className="text-[13px]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled(!open)}
        className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
      >
        <Brain aria-hidden className="size-3.5" />
        <span className={cn('font-medium', streaming && 'text-shimmer')}>{streaming ? 'Thinking' : 'Thought'}</span>
        <ChevronRight aria-hidden className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
      </button>
      {open && <p className="mt-1.5 border-l-2 border-border pl-3 whitespace-pre-wrap text-muted-foreground">{text}</p>}
    </div>
  );
}
