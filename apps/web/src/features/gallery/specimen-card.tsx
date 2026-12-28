import { MessagePart } from '@/features/chat';
import type { Specimen } from './specimens';

export function SpecimenCard({ specimen }: { specimen: Specimen }) {
  const { part } = specimen;
  const state = 'state' in part && part.state ? part.state : null;

  return (
    <article className="flex flex-col gap-2.5 rounded-xl glass p-3.5">
      <header>
        <h3 className="text-sm font-medium">{specimen.title}</h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <code className="rounded-sm bg-muted px-1 font-mono">{part.type}</code>
          {state && <code className="rounded-sm bg-muted px-1 font-mono">{state}</code>}
          {specimen.note}
        </p>
      </header>
      <div className="rounded-lg border border-dashed border-border bg-card p-3">
        <MessagePart part={part} live={state === 'streaming'} />
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Part as stored in message.parts
        </summary>
        <pre className="scrollbar-thin mt-1.5 max-h-48 overflow-auto rounded-md bg-muted/60 p-2 font-mono text-[11px] leading-4">
          {JSON.stringify(part, null, 2)}
        </pre>
      </details>
    </article>
  );
}
