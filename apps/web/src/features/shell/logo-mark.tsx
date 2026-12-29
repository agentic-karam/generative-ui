import { cn } from '@/lib/cn';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-5', className)}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="var(--brand)" />
      <path fill="var(--brand-foreground)" d="M13.4 5 7.6 13.1h3.7L10.4 19l6-8.3h-3.8L13.4 5Z" />
    </svg>
  );
}
