'use client';

import type { ZueslyDataParts } from '@zuesly/contracts';
import { GitCommitHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

/** A persistent data part: the checkpoint the run saved, kept in the message so it is still here after a reload. */
export function VersionPart({ data }: { data: ZueslyDataParts['version'] }) {
  const { orgSlug, appSlug } = useParams<{ orgSlug?: string; appSlug?: string }>();
  const body = (
    <>
      <GitCommitHorizontal aria-hidden className="size-4 text-brand" />
      <span className="font-medium">Version {data.number}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{data.label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{data.fileCount} files</span>
    </>
  );
  const className = 'flex h-9 items-center gap-2 rounded-lg border border-brand/25 bg-brand-soft/40 px-2.5 text-[13px]';

  if (!orgSlug || !appSlug) return <div className={className}>{body}</div>;
  return (
    <Link href={`/org/${orgSlug}/app/${appSlug}/versions`} className={`${className} hover:bg-brand-soft`}>
      {body}
    </Link>
  );
}
