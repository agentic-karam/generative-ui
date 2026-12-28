'use client';

import type { Session } from '@zuesly/contracts';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api/client';

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const session = await api<Session>('/auth/login', {
        method: 'POST',
        body: { email: form.get('email'), name: form.get('name') },
      });
      router.replace(`/org/${session.orgs[0]!.slug}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in');
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Name
        <Input name="name" autoComplete="name" required maxLength={80} className="h-9" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Email
        <Input name="email" type="email" autoComplete="email" required className="h-9" />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="brand" size="lg" disabled={pending} className="mt-1">
        {pending ? 'Signing in' : 'Continue'}
      </Button>
    </form>
  );
}
