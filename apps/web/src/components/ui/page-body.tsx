import type { ReactNode } from 'react';

export function PageBody({ children }: { children: ReactNode }) {
  return (
    <div className="scrollbar-thin flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">{children}</div>
    </div>
  );
}
