import type { AccessEntry } from '@zuesly/contracts';
import type { Metadata } from 'next';
import { PageBody } from '@/components/ui/page-body';
import { PageHeader } from '@/components/ui/page-header';
import { AccessRow } from '@/features/users/access-row';
import { InviteForm } from '@/features/users/invite-form';
import { serverApi } from '@/lib/api/server';
import { type AppPageProps, appFromParams } from '@/lib/app-page';

export const metadata: Metadata = { title: 'Users & Access' };

export default async function UsersPage({ params }: AppPageProps) {
  const { app, role } = await appFromParams(params);
  const { entries } = await serverApi<{ entries: AccessEntry[] }>(`/apps/${app.id}/access`);
  const canManage = role === 'owner';

  return (
    <PageBody>
      <PageHeader title="Users & Access" description="Who can open this app in the editor, and what they can change." />
      {canManage && <InviteForm appId={app.id} />}
      <ul className="divide-y divide-border-faint rounded-lg border bg-card">
        {entries.map((entry) => (
          <AccessRow key={entry.id} entry={entry} appId={app.id} canManage={canManage} />
        ))}
      </ul>
    </PageBody>
  );
}
