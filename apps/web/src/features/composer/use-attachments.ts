'use client';

import type { FileUIPart } from 'ai';
import { useCallback, useState } from 'react';

const MAX_FILES = 3;
const MAX_BYTES = 600_000;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Images ride inside the message as data-URL file parts, so they are capped small and few. */
export function useAttachments() {
  const [files, setFiles] = useState<FileUIPart[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function add(list: FileList | null) {
    if (!list) return;
    const picked = [...list].filter((file) => file.type.startsWith('image/'));
    const fits = picked.filter((file) => file.size <= MAX_BYTES);
    setError(fits.length < picked.length ? 'Images over 600 KB were skipped.' : null);
    const parts = await Promise.all(
      fits.map(
        async (file): Promise<FileUIPart> => ({
          type: 'file',
          mediaType: file.type,
          filename: file.name,
          url: await readAsDataUrl(file),
        }),
      ),
    );
    setFiles((current) => [...current, ...parts].slice(0, MAX_FILES));
  }

  const restore = useCallback((saved: FileUIPart[]) => setFiles(saved.slice(0, MAX_FILES)), []);

  return {
    files,
    restore,
    error,
    add,
    remove: (index: number) => setFiles((current) => current.filter((_, i) => i !== index)),
    clear: () => setFiles([]),
  };
}
