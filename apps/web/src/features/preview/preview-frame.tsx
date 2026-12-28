'use client';

import { cn } from '@/lib/cn';
import { DEVICES, type Device } from './devices';
import { usePreview, usePreviewSrc, usePreviewStore } from './preview-context';

/**
 * Trap: no `allow-same-origin` in the sandbox. With it, generated code would
 * run with the api origin's storage and could call the api as the owner.
 * Without it the frame has an opaque origin and postMessage is the only door.
 */
const SANDBOX = 'allow-scripts allow-forms allow-modals';

export function PreviewFrame({ device }: { device: Device }) {
  const store = usePreviewStore();
  const src = usePreviewSrc();
  const reloadKey = usePreview((s) => s.reloadKey);

  return (
    <div className={cn('flex min-h-0 flex-1 justify-center', device !== 'desktop' && 'bg-muted p-4')}>
      <iframe
        key={reloadKey}
        ref={store.attach}
        title="App preview"
        src={src}
        sandbox={SANDBOX}
        onLoad={() => store.post({ type: 'ping' })}
        style={{ width: DEVICES[device].width }}
        className={cn('h-full max-w-full bg-preview-canvas', device !== 'desktop' && 'rounded-lg border shadow-sm')}
      />
    </div>
  );
}
