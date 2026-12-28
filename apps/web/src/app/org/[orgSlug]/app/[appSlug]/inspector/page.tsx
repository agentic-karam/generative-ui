import type { Run } from '@zuesly/contracts';
import type { Metadata } from 'next';
import { RunExplorer } from '@/features/replay/run-explorer';
import { serverApi } from '@/lib/api/server';
import { getAppShell } from '@/lib/data';

export const metadata: Metadata = { title: 'Stream Inspector' };

type Props = { params: Promise<{ orgSlug: string; appSlug: string }> };

export default async function Page({ params }: Props) {
  const { orgSlug, appSlug } = await params;
  const { threads } = await getAppShell(orgSlug, appSlug);
  const perThread = await Promise.all(
    threads.map(async (thread) => {
      const { runs } = await serverApi<{ runs: Run[] }>(`/threads/${thread.id}/runs`);
      return runs.map((run) => ({ ...run, threadTitle: thread.title }));
    }),
  );
  const runs = perThread.flat().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return <RunExplorer runs={runs} />;
}
