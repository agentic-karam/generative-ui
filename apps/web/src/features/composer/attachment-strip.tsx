import type { FileUIPart } from 'ai';
import { X } from 'lucide-react';

export function AttachmentStrip({ files, onRemove }: { files: FileUIPart[]; onRemove: (index: number) => void }) {
  if (files.length === 0) return null;
  return (
    <ul className="flex gap-1.5 px-1.5 pt-1">
      {files.map((file, index) => (
        <li key={file.url.slice(-24)} className="relative">
          {/* biome-ignore lint/performance/noImgElement: a data URL has nothing for the image optimiser to do */}
          <img src={file.url} alt={file.filename ?? 'Attachment'} className="size-12 rounded-md border object-cover" />
          <button
            type="button"
            aria-label={`Remove ${file.filename ?? 'attachment'}`}
            onClick={() => onRemove(index)}
            className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border bg-card shadow-sm hover:bg-muted"
          >
            <X aria-hidden className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
