import type { FileEntry } from '@zuesly/contracts';
import { FileCode2, FileImage, FileText } from 'lucide-react';
import Link from 'next/link';
import { formatBytes } from '@/lib/format';

function iconFor(path: string) {
  if (/\.(svg|png|jpg|gif|webp)$/.test(path)) return FileImage;
  if (/\.(html|css|js|json)$/.test(path)) return FileCode2;
  return FileText;
}

export function FileTable({ files, base }: { files: FileEntry[]; base: string }) {
  return (
    <table className="w-full overflow-hidden rounded-lg border bg-card text-sm">
      <thead className="border-b border-border-faint text-left text-xs text-muted-foreground">
        <tr>
          <th className="h-9 px-3 font-medium">Name</th>
          <th className="px-3 font-medium">Size</th>
          <th className="px-3 font-medium">Content hash</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border-faint">
        {files.map((file) => {
          const Icon = iconFor(file.path);
          return (
            <tr key={file.path} className="hover:bg-muted/50">
              <td className="h-10 px-3">
                <Link
                  href={`${base}/code?file=${encodeURIComponent(file.path)}`}
                  className="flex items-center gap-2 font-medium hover:underline"
                >
                  <Icon aria-hidden className="size-4 text-muted-foreground" />
                  {file.path}
                </Link>
              </td>
              <td className="px-3 text-muted-foreground tabular-nums">{formatBytes(file.bytes)}</td>
              <td className="px-3 font-mono text-xs text-muted-foreground">{file.hash.slice(0, 12)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
