import type { Metadata } from 'next';
import { AppGrid } from '@/features/home/app-grid';
import { HomeComposer } from '@/features/home/home-composer';
import { getApps, getSession } from '@/lib/data';

export const metadata: Metadata = { title: 'Home' };

export default async function HomePage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const [session, apps] = await Promise.all([getSession(), getApps(orgSlug)]);

  return (
    <div className="scrollbar-thin flex flex-1 flex-col items-center gap-12 overflow-y-auto px-6 pt-[14vh] pb-12">
      <div className="flex w-full flex-col items-center gap-6">
        <h1 className="text-center text-3xl font-semibold tracking-tight text-balance">
          What will you build, {session.user.name.split(' ')[0]}?
        </h1>
        <HomeComposer orgSlug={orgSlug} />
      </div>
      <AppGrid apps={apps} orgSlug={orgSlug} />
    </div>
  );
}
