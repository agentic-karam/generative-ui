'use client';

import { useState } from 'react';
import { ConsoleDrawer } from './console-drawer';
import type { Device } from './devices';
import { PreviewFrame } from './preview-frame';
import { PreviewToolbar } from './preview-toolbar';

export function PreviewPanel() {
  const [device, setDevice] = useState<Device>('desktop');
  return (
    <div className="flex h-full min-w-0 flex-col">
      <PreviewToolbar device={device} onDevice={setDevice} />
      <PreviewFrame device={device} />
      <ConsoleDrawer />
    </div>
  );
}
