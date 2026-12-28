'use client';

import type { ZueslyMessagePart } from '@zuesly/contracts';
import { CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useChatActions } from '../chat-context';

type Part = Extract<ZueslyMessagePart, { type: 'tool-askChoice' }>;

/**
 * A tool with no server `execute`: the stream ends with this part in
 * `input-available`, and the click below is its result. `addToolOutput`
 * completes the part, and `sendAutomaticallyWhen` posts the message back so
 * the agent continues.
 */
export function AskChoicePart({ part }: { part: Part }) {
  const actions = useChatActions();
  if (part.state === 'input-streaming' || !part.input) return null;
  const answer = part.state === 'output-available' ? part.output.answer : null;

  return (
    <div className="rounded-lg border border-brand/30 bg-brand-soft/40 p-3">
      <p className="flex items-start gap-2 text-sm font-medium">
        <CircleHelp aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
        {part.input.question}
      </p>
      <div className="mt-2.5 flex flex-wrap gap-1.5 pl-6">
        {part.input.options.map((option) => (
          <Button
            key={option}
            size="sm"
            variant={answer === option ? 'brand' : 'outline'}
            disabled={answer !== null || !actions}
            onClick={() =>
              actions?.addToolOutput({ tool: 'askChoice', toolCallId: part.toolCallId, output: { answer: option } })
            }
          >
            {option}
          </Button>
        ))}
      </div>
    </div>
  );
}
