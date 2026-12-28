import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { LAYOUT_COOKIE, parseLayout } from '@/features/workbench/layout-cookie';
import { Workbench } from '@/features/workbench/workbench';

/** The split is read from a cookie so the server renders the owner's widths: no jump after hydration. */
export default async function WorkbenchLayout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get(LAYOUT_COOKIE)?.value;
  return <Workbench defaultLayout={parseLayout(saved)}>{children}</Workbench>;
}
