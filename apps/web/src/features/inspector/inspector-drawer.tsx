'use client';

import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { InspectorView } from './inspector-view';

/** The live inspector under the chat: the same response body the chat is rendering, chunk by chunk. */
export function InspectorDrawer({ onClose }: { onClose: () => void }) {
  return (
    <section
      aria-label="Stream inspector"
      className="flex h-[46%] shrink-0 flex-col border-t border-border bg-card backdrop-blur-xl"
    >
      <InspectorView
        layout="stacked"
        emptyHint="Send a message and every chunk of the response appears here as it arrives."
        actions={
          <IconButton label="Close inspector" className="size-6" onClick={onClose}>
            <X />
          </IconButton>
        }
      />
    </section>
  );
}
