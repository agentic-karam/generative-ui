'use client';

import { useMemo, useState } from 'react';
import type { EventGroup } from './types';
import { useInspector } from './use-inspector';

/** Selection and filter state for one inspector view over the shared store. */
export function useInspectorView(pinnedRunId?: string) {
  const { runs, version } = useInspector();
  const [chosenRunId, setRunId] = useState<string | null>(null);
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<EventGroup>>(new Set());

  const run =
    runs.find((candidate) => candidate.id === (pinnedRunId ?? chosenRunId)) ?? (pinnedRunId ? undefined : runs.at(-1));
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` is what changes when rows are patched in place
  const events = useMemo(
    () => (run ? run.events.filter((event) => !hidden.has(event.group)) : []),
    [run, hidden, version],
  );

  function toggleGroup(group: EventGroup) {
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(group)) next.add(group);
      return next;
    });
  }

  function selectRun(id: string) {
    setRunId(id);
    setSelectedSeq(null);
  }

  return {
    runs,
    run,
    events,
    hidden,
    toggleGroup,
    selectRun,
    selectedSeq,
    setSelectedSeq,
    selected: run?.events[selectedSeq ?? -1],
  };
}
