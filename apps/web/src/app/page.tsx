import { redirect } from 'next/navigation';
import { getSession } from '@/lib/data';

export default async function RootPage() {
  const session = await getSession();
  redirect(`/org/${session.orgs[0]!.slug}`);
}
