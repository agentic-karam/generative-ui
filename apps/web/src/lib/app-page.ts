import 'server-only';
import { getAppShell } from './data';

export type AppPageProps = { params: Promise<{ orgSlug: string; appSlug: string }> };

/** The app a section page belongs to; shared with the layout through `cache`, so it costs no extra request. */
export async function appFromParams(params: AppPageProps['params']) {
  const { orgSlug, appSlug } = await params;
  return getAppShell(orgSlug, appSlug);
}
