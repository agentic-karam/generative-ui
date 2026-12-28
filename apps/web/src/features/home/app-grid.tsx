import type { App } from '@zuesly/contracts';
import Link from 'next/link';
import { timeAgo } from '@/lib/format';

export function AppGrid({ apps, orgSlug }: { apps: App[]; orgSlug: string }) {
  if (apps.length === 0) return null;
  return (
    <section aria-labelledby="my-apps" className="w-full max-w-4xl">
      <h2 id="my-apps" className="mb-3 text-sm font-medium">
        My apps
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
        {apps.map((app) => (
          <li key={app.id}>
            <Link
              href={`/org/${orgSlug}/app/${app.slug}`}
              className="flex h-full flex-col rounded-xl glass p-3.5 transition-transform hover:-translate-y-0.5"
            >
              <span className="truncate text-sm font-medium">{app.name}</span>
              <span className="mt-1 line-clamp-2 flex-1 text-xs text-muted-foreground">{app.description}</span>
              <span className="mt-3 text-xs text-muted-foreground">
                Version {app.headVersion} · {timeAgo(app.updatedAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
