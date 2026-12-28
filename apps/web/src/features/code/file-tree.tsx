import { ChevronDown, FileCode2 } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { TreeNode } from './build-tree';

type Props = { nodes: TreeNode[]; selected: string; base: string; depth?: number };

export function FileTree({ nodes, selected, base, depth = 0 }: Props) {
  return (
    <ul className="flex flex-col gap-px">
      {nodes.map((node) => (
        <li key={node.path}>
          {node.children.length > 0 ? (
            <>
              <p
                className="flex h-7 items-center gap-1.5 text-xs font-medium text-muted-foreground"
                style={{ paddingLeft: 8 + depth * 12 }}
              >
                <ChevronDown aria-hidden className="size-3.5" />
                {node.name}
              </p>
              <FileTree nodes={node.children} selected={selected} base={base} depth={depth + 1} />
            </>
          ) : (
            <Link
              href={`${base}/code?file=${encodeURIComponent(node.path)}`}
              aria-current={node.path === selected ? 'page' : undefined}
              style={{ paddingLeft: 8 + depth * 12 }}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-md pr-2 text-[13px] hover:bg-muted',
                node.path === selected && 'bg-muted font-medium',
              )}
            >
              <FileCode2 aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{node.name}</span>
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
