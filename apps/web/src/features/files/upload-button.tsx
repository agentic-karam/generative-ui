'use client';

import { Upload } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/use-action';

const MAX_BYTES = 200_000;

/** App files are text (HTML, CSS, JS, SVG, JSON): the same store the agent writes to. */
export function UploadButton({ appId }: { appId: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const action = useAction();

  function upload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    action.run(async () => {
      if (file.size > MAX_BYTES) throw new Error('Files are limited to 200 KB.');
      await api(`/apps/${appId}/files/content`, {
        method: 'PUT',
        body: { path: file.name.replaceAll(' ', '-'), content: await file.text() },
      });
    });
  }

  return (
    <div className="flex items-center gap-3">
      {action.error && (
        <p role="alert" className="text-sm text-destructive">
          {action.error}
        </p>
      )}
      <input
        ref={picker}
        type="file"
        hidden
        accept=".html,.css,.js,.json,.svg,.txt,.md"
        onChange={(event) => upload(event.target.files)}
      />
      <Button variant="primary" disabled={action.pending} onClick={() => picker.current?.click()}>
        <Upload aria-hidden /> Upload
      </Button>
    </div>
  );
}
