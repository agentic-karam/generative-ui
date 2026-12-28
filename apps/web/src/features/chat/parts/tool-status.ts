export type ToolStatus = 'running' | 'waiting' | 'done' | 'error' | 'denied';

/** Collapses the SDK's tool part states into what a card needs to show. */
export function toolStatus(state: string): ToolStatus {
  if (state === 'output-available') return 'done';
  if (state === 'output-error') return 'error';
  if (state === 'output-denied') return 'denied';
  if (state === 'approval-requested') return 'waiting';
  return 'running';
}
