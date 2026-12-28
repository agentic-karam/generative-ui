'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/**
 * Runs a mutation, then re-renders the Server Components that own the data.
 * `pending` stays true until the refreshed tree has arrived, so a list never
 * flashes its old rows between the write and the read.
 */
export function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Something went wrong');
      }
    });
  }

  return { run, pending, error };
}
