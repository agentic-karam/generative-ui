import { cn } from '@/lib/cn';
import { LogoMark } from './logo-mark';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 text-[17px] font-semibold tracking-tight', className)}>
      <LogoMark />
      Zuesly
    </span>
  );
}
