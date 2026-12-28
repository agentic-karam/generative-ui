import type { Version } from '@zuesly/contracts';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { timeAgo } from '@/lib/format';

const KIND = {
  initial: { label: 'Start', tone: 'neutral' },
  ai: { label: 'Agent', tone: 'brand' },
  visual: { label: 'Visual', tone: 'success' },
  manual: { label: 'Manual', tone: 'neutral' },
  restore: { label: 'Restore', tone: 'warning' },
} as const;

type Props = {
  versions: Version[];
  selectedId: string | undefined;
  head: number;
  onSelect: (version: Version) => void;
};

export function VersionList({ versions, selectedId, head, onSelect }: Props) {
  return (
    <ol aria-label="Versions" className="scrollbar-thin w-80 shrink-0 overflow-y-auto border-r border-border-faint p-2">
      {versions.map((version) => (
        <li key={version.id}>
          <button
            type="button"
            aria-current={version.id === selectedId}
            onClick={() => onSelect(version)}
            className={cn(
              'flex w-full flex-col gap-1 rounded-md px-2.5 py-2 text-left hover:bg-muted',
              version.id === selectedId && 'bg-muted',
            )}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <span className="tabular-nums">v{version.number}</span>
              <span className="min-w-0 flex-1 truncate font-normal">{version.label}</span>
              {version.number === head && <Badge tone="success">Live</Badge>}
            </span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge tone={KIND[version.kind].tone}>{KIND[version.kind].label}</Badge>
              {version.fileCount} files · {version.createdBy} · {timeAgo(version.createdAt)}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}
