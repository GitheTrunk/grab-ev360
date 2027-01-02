import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Figma "Summary row": a label and its value. total is for the one number that matters most. */
export function SummaryRow({ label, value, total }: { label: ReactNode; value: ReactNode; total?: boolean }) {
  return (
    <div data-slot="summary-row" className="flex items-start justify-between gap-4">
      <dt className={cn('min-w-0 flex-1', total ? 'type-h3' : 'type-body text-text-2')}>{label}</dt>
      <dd className={cn('text-right', total ? 'type-h2' : 'type-body-medium')}>{value}</dd>
    </div>
  );
}

export function SummaryList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn('flex flex-col gap-3', className)}>{children}</dl>;
}
