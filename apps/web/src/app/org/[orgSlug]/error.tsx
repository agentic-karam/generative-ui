'use client';

import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function OrgError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={<CircleAlert />}
      title="This page could not load"
      hint={error.message}
      action={
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
      }
    />
  );
}
