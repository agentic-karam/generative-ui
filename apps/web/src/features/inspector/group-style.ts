import type { EventGroup } from './types';

export const GROUPS: { id: EventGroup; label: string; dot: string }[] = [
  { id: 'lifecycle', label: 'Lifecycle', dot: 'bg-event-lifecycle' },
  { id: 'text', label: 'Text', dot: 'bg-event-text' },
  { id: 'reasoning', label: 'Reasoning', dot: 'bg-event-reasoning' },
  { id: 'tool', label: 'Tools', dot: 'bg-event-tool' },
  { id: 'data', label: 'Data', dot: 'bg-event-data' },
  { id: 'meta', label: 'Metadata', dot: 'bg-event-meta' },
  { id: 'error', label: 'Errors', dot: 'bg-event-error' },
];

export const GROUP_DOT = Object.fromEntries(GROUPS.map((group) => [group.id, group.dot])) as Record<EventGroup, string>;
