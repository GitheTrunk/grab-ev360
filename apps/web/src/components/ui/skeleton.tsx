import { cn } from '@/lib/utils';

const bar = 'rounded-field bg-disabled motion-safe:animate-pulse';

/** Figma "Skeleton": holds the place of a vehicle card while it loads. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div data-slot="skeleton" aria-hidden className={cn('flex items-center gap-3 rounded-button bg-surface p-3 border border-border', className)}>
      <div className={cn(bar, 'h-19.5 w-26 shrink-0')} />
      <div className="flex flex-1 flex-col gap-3"><div className={cn(bar, 'h-4 w-35')} /><div className={cn(bar, 'h-3 w-25')} /><div className={cn(bar, 'h-4 w-18')} /></div>
    </div>
  );
}
