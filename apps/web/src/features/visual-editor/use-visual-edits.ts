'use client';

import type { Version, VisualEdit } from '@zuesly/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { usePreview, usePreviewStore } from '@/features/preview';
import { api } from '@/lib/api/client';

type SaveResult = { version: Version; applied: number; skipped: number };

/**
 * Edits are applied twice. Live: each change is posted to the iframe, which
 * restyles the element at once. On save: the same list goes to the api, which
 * rewrites the HTML file itself, so the change survives a reload.
 */
export function useVisualEdits(appId: string) {
  const store = usePreviewStore();
  const router = useRouter();
  const ready = usePreview((s) => s.ready);
  const selection = usePreview((s) => s.selection);
  const [edits, setEdits] = useState<Record<string, VisualEdit>>({});
  const [status, setStatus] = useState<{ saving: boolean; message: string | null }>({ saving: false, message: null });

  // A reload gives the frame a fresh bridge in mode "off", so select mode is re-sent on every ready.
  useEffect(() => {
    if (ready) store.post({ type: 'mode', mode: 'select' });
    return () => store.post({ type: 'mode', mode: 'off' });
  }, [ready, store]);

  function change(patch: { styles?: Record<string, string>; text?: string }) {
    if (!selection) return;
    const id = selection.nodePath.join('.');
    store.post({ type: 'apply', nodePath: selection.nodePath, styles: patch.styles ?? {}, text: patch.text });
    setEdits((current) => {
      const previous = current[id] ?? { file: selection.file, nodePath: selection.nodePath, styles: {} };
      return {
        ...current,
        [id]: { ...previous, styles: { ...previous.styles, ...patch.styles }, text: patch.text ?? previous.text },
      };
    });
  }

  function discard() {
    setEdits({});
    setStatus({ saving: false, message: null });
    store.reload();
  }

  async function save() {
    setStatus({ saving: true, message: null });
    try {
      const result = await api<SaveResult>(`/apps/${appId}/visual-edits`, {
        method: 'POST',
        body: { edits: Object.values(edits) },
      });
      setEdits({});
      setStatus({
        saving: false,
        message: `Saved as version ${result.version.number}${result.skipped ? `, ${result.skipped} skipped` : ''}.`,
      });
      store.reload();
      router.refresh();
    } catch (cause) {
      setStatus({ saving: false, message: cause instanceof Error ? cause.message : 'Could not save' });
    }
  }

  const current = selection ? edits[selection.nodePath.join('.')] : undefined;
  return {
    selection,
    current,
    count: Object.keys(edits).length,
    change,
    discard,
    save,
    deselect: () => store.post({ type: 'deselect' }),
    ...status,
  };
}

export type VisualEdits = ReturnType<typeof useVisualEdits>;
