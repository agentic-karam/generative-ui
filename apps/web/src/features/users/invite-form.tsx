'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/use-action';

export function InviteForm({ appId }: { appId: string }) {
  const action = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    action.run(async () => {
      await api(`/apps/${appId}/access`, {
        method: 'POST',
        body: { email: data.get('email'), role: data.get('role') },
      });
      form.reset();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input name="email" type="email" required placeholder="name@company.com" aria-label="Email to invite" />
        <select
          name="role"
          aria-label="Role"
          defaultValue="editor"
          className="h-8 rounded-md border bg-card px-2 text-sm"
        >
          <option value="editor">Editor</option>
          <option value="viewer">Viewer</option>
        </select>
        <Button type="submit" variant="primary" disabled={action.pending}>
          Invite
        </Button>
      </div>
      {action.error && (
        <p role="alert" className="text-sm text-destructive">
          {action.error}
        </p>
      )}
    </form>
  );
}
