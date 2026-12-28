'use client';

import { ExternalLink, Monitor, RotateCw, Smartphone, Tablet } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { Segmented } from '@/components/ui/segmented';
import type { Device } from './devices';
import { usePreview, usePreviewSrc, usePreviewStore } from './preview-context';

const DEVICE_OPTIONS = [
  { value: 'desktop' as const, label: <Monitor aria-label="Desktop" /> },
  { value: 'tablet' as const, label: <Tablet aria-label="Tablet" /> },
  { value: 'mobile' as const, label: <Smartphone aria-label="Mobile" /> },
];

export function PreviewToolbar({ device, onDevice }: { device: Device; onDevice: (device: Device) => void }) {
  const store = usePreviewStore();
  const src = usePreviewSrc();
  const title = usePreview((s) => s.title);
  const ready = usePreview((s) => s.ready);

  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border-faint px-2">
      <IconButton label="Reload preview" onClick={store.reload}>
        <RotateCw className={ready ? undefined : 'animate-spin'} />
      </IconButton>
      <div className="flex h-7 min-w-0 flex-1 items-center rounded-md bg-muted px-2.5 text-xs text-muted-foreground">
        <span className="truncate">{title || 'index.html'}</span>
      </div>
      <Segmented label="Preview width" value={device} options={DEVICE_OPTIONS} onChange={onDevice} />
      <IconButton label="Open preview in a new tab" onClick={() => window.open(src, '_blank', 'noopener')}>
        <ExternalLink />
      </IconButton>
    </div>
  );
}
