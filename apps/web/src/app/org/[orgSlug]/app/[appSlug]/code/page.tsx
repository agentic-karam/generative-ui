import type { FileContent, FileEntry } from '@zuesly/contracts';
import { Code2 } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/ui/empty-state';
import { buildTree } from '@/features/code/build-tree';
import { CodePane } from '@/features/code/code-pane';
import { FileTree } from '@/features/code/file-tree';
import { highlight } from '@/features/code/highlight';
import { serverApi } from '@/lib/api/server';
import { type AppPageProps, appFromParams } from '@/lib/app-page';

export const metadata: Metadata = { title: 'Codebase' };

type Props = AppPageProps & { searchParams: Promise<{ file?: string }> };

export default async function CodePage({ params, searchParams }: Props) {
  const [{ orgSlug, appSlug }, { file: requested }] = await Promise.all([params, searchParams]);
  const { app, role } = await appFromParams(params);
  const { files } = await serverApi<{ files: FileEntry[] }>(`/apps/${app.id}/files`);
  const paths = files.map((file) => file.path);
  const selected = paths.find((path) => path === requested) ?? paths.find((path) => path === 'index.html') ?? paths[0];
  if (!selected)
    return (
      <EmptyState
        icon={<Code2 />}
        title="No code yet"
        hint="Ask the agent to build something and its files appear here."
      />
    );

  const file = await serverApi<FileContent>(`/apps/${app.id}/files/content?path=${encodeURIComponent(selected)}`);
  return (
    <div className="flex min-h-0 flex-1">
      <nav aria-label="Files" className="scrollbar-thin w-56 shrink-0 overflow-y-auto border-r border-border-faint p-2">
        <FileTree nodes={buildTree(paths)} selected={selected} base={`/org/${orgSlug}/app/${appSlug}`} />
      </nav>
      <CodePane
        key={file.hash}
        appId={app.id}
        path={file.path}
        content={file.content}
        html={await highlight(file.path, file.content)}
        editable={role !== 'viewer'}
      />
    </div>
  );
}
