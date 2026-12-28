'use client';

import type { ReactNode } from 'react';
import { Group, type Layout, Panel, Separator } from 'react-resizable-panels';
import { PreviewPanel } from '@/features/preview';
import { LAYOUT_COOKIE } from './layout-cookie';

type Props = { children: ReactNode; defaultLayout: Layout | undefined };

/**
 * The split view the AI editor and the visual editor share. The preview sits
 * in the layout, not the page, so moving between the two keeps the iframe
 * (and whatever the owner did inside it) alive.
 */
export function Workbench({ children, defaultLayout }: Props) {
  function remember(layout: Layout) {
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in Firefox or Safari
    document.cookie = `${LAYOUT_COOKIE}=${encodeURIComponent(JSON.stringify(layout))}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <Group orientation="horizontal" className="min-h-0 flex-1" defaultLayout={defaultLayout} onLayoutChanged={remember}>
      <Panel id="tools" defaultSize="40%" minSize="360px" maxSize="65%" className="flex min-w-0 flex-col">
        {children}
      </Panel>
      <Separator className="w-px bg-border-faint transition-colors hover:bg-brand data-[separator=active]:bg-brand" />
      <Panel id="preview" minSize="320px">
        <PreviewPanel />
      </Panel>
    </Group>
  );
}
