import type { FileEntry } from '@zuesly/contracts';
import { FolderOpen } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/ui/empty-state';
import { PageBody } from '@/components/ui/page-body';
import { PageHeader } from '@/components/ui/page-header';
import { FileTable } from '@/features/files/file-table';
import { UploadButton } from '@/features/files/upload-button';
import { serverApi } from '@/lib/api/server';
import { type AppPageProps, appFromParams } from '@/lib/app-page';

export const metadata: Metadata = { title: 'Files & Media' };

export default async function FilesPage({ params }: AppPageProps) {
  const { orgSlug, appSlug } = await params;
  const { app, role } = await appFromParams(params);
  const { files } = await serverApi<{ files: FileEntry[] }>(`/apps/${app.id}/files`);

  return (
    <PageBody>
      <PageHeader
        title="Files & Media"
        description="Every file in the app's working tree. The agent, the visual editor and uploads all write here."
        actions={role !== 'viewer' && <UploadButton appId={app.id} />}
      />
      {files.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="No files yet"
          hint="Ask the agent to build something, or upload a file."
        />
      ) : (
        <FileTable files={files} base={`/org/${orgSlug}/app/${appSlug}`} />
      )}
    </PageBody>
  );
}
