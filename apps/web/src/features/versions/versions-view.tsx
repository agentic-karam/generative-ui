'use client';

import type { Version } from '@zuesly/contracts';
import { useState } from 'react';
import { useApp } from '@/features/app';
import { VersionList } from './version-list';
import { VersionPreview } from './version-preview';

export function VersionsView({ versions, previewOrigin }: { versions: Version[]; previewOrigin: string }) {
  const { app, role } = useApp();
  const [selectedId, setSelectedId] = useState(versions[0]?.id);
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];

  return (
    <div className="flex min-h-0 flex-1">
      <VersionList
        versions={versions}
        selectedId={selected?.id}
        head={app.headVersion}
        onSelect={(version) => setSelectedId(version.id)}
      />
      {selected && (
        <VersionPreview
          appId={app.id}
          version={selected}
          isHead={selected.number === app.headVersion}
          canRestore={role !== 'viewer'}
          previewOrigin={previewOrigin}
        />
      )}
    </div>
  );
}
