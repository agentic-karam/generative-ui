import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/page-header';
import { SpecimenCard } from '@/features/gallery/specimen-card';
import { SPECIMEN_GROUPS } from '@/features/gallery/specimens';
import { StreamPlayground } from '@/features/gallery/stream-playground';

export const metadata: Metadata = { title: 'Component Library' };

export default function GalleryPage() {
  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-8">
        <PageHeader
          title="Component Library"
          description="The server never sends markup. It sends typed parts, and each part type maps to one of these components."
        />
        <section aria-labelledby="playground" className="flex flex-col gap-3">
          <h2 id="playground" className="text-sm font-medium">
            Watch a message assemble
          </h2>
          <StreamPlayground />
        </section>
        {SPECIMEN_GROUPS.map((group) => (
          <section key={group.heading} aria-label={group.heading} className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-medium">{group.heading}</h2>
              <p className="text-sm text-muted-foreground">{group.summary}</p>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] items-start gap-3">
              {group.specimens.map((specimen) => (
                <SpecimenCard key={specimen.title} specimen={specimen} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
