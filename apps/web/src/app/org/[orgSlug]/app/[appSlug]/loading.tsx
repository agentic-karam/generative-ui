import { Skeleton } from '@/components/ui/skeleton';

/** Shown while a section's Server Component waits on the api, so navigation answers at once. */
export default function Loading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="mt-4 h-48 w-full" />
    </div>
  );
}
