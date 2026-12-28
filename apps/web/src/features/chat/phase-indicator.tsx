import type { AgentPhase } from '@zuesly/contracts';

const LABEL: Record<AgentPhase, string> = {
  queued: 'Queued',
  thinking: 'Thinking',
  streaming: 'Writing',
  tooling: 'Working',
  saving: 'Saving a version',
  done: 'Done',
};

type Props = { phase: { phase: AgentPhase; label?: string } | null; queued: number };

/** Driven by transient `data-agent-phase` parts: status the owner sees now and nobody needs to store. */
export function PhaseIndicator({ phase, queued }: Props) {
  if (!phase && queued === 0) return null;
  return (
    <div role="status" className="flex h-6 items-center gap-2 px-4 text-xs text-muted-foreground">
      {phase && <span className="text-shimmer font-medium">{phase.label ?? LABEL[phase.phase]}</span>}
      {queued > 0 && <span>{queued} queued</span>}
    </div>
  );
}
