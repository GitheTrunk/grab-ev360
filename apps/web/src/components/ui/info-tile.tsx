import type { LucideIcon } from '@/assets/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Figma "Info tile": a small card with a label, a value and an icon. */
export function InfoTile({ label, value, icon: Icon, className }: { label: string; value: ReactNode; icon: LucideIcon; className?: string }) {
  return (
    <div data-slot="info-tile" className={cn('flex min-h-19.5 w-full flex-col gap-1 rounded-card bg-surface p-3 border border-border', className)}>
      <p className="flex items-center gap-2"><span className="type-caption min-w-0 flex-1 text-text-2">{label}</span><Icon aria-hidden className="size-5 shrink-0 text-primary" /></p>
      <p className="type-body-strong">{value}</p>
    </div>
  );
}
