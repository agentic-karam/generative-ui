import type { RoadmapItem as Item } from '@zuesly/contracts';
import { Map as MapIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/ui/empty-state';
import { PageBody } from '@/components/ui/page-body';
import { PageHeader } from '@/components/ui/page-header';
import { AddItemForm } from '@/features/roadmap/add-item-form';
import { RoadmapItem } from '@/features/roadmap/roadmap-item';
import { serverApi } from '@/lib/api/server';
import { type AppPageProps, appFromParams } from '@/lib/app-page';

export const metadata: Metadata = { title: 'Roadmap' };

export default async function RoadmapPage({ params }: AppPageProps) {
  const { app, role } = await appFromParams(params);
  const { items } = await serverApi<{ items: Item[] }>(`/apps/${app.id}/roadmap`);
  const editable = role !== 'viewer';

  return (
    <PageBody>
      <PageHeader
        title="Roadmap"
        description="What the agent plans to build, and what you add. The agent reads this list at the start of every run."
      />
      {editable && <AddItemForm appId={app.id} />}
      {items.length === 0 ? (
        <EmptyState
          icon={<MapIcon />}
          title="Nothing planned yet"
          hint="The agent adds items as it works. You can add your own above."
        />
      ) : (
        <ul className="divide-y divide-border-faint rounded-lg border bg-card">
          {items.map((item) => (
            <RoadmapItem key={item.id} item={item} appId={app.id} editable={editable} />
          ))}
        </ul>
      )}
    </PageBody>
  );
}
