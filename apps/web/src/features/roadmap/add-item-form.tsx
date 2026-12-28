'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/use-action';

export function AddItemForm({ appId }: { appId: string }) {
  const action = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = String(new FormData(form).get('title') ?? '').trim();
    if (!title) return;
    action.run(async () => {
      await api(`/apps/${appId}/roadmap`, { method: 'POST', body: { title } });
      form.reset();
    });
  }

  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input name="title" maxLength={120} placeholder="Add something to build next" aria-label="New roadmap item" />
      <Button type="submit" variant="primary" disabled={action.pending}>
        Add
      </Button>
    </form>
  );
}
