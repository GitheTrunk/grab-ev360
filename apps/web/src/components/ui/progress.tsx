import { Progress as ProgressPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** value is a percent. Give it a label, or hide it when the number beside it says the same. */
export function Progress({ className, value = 0, tone = 'brand', ...props }: ComponentProps<typeof ProgressPrimitive.Root> & { value?: number; tone?: 'brand' | 'electric' | 'petrol' | 'danger' }) {
  const pct = Math.min(100, Math.max(0, value ?? 0));
  return (
    <ProgressPrimitive.Root data-slot="progress" value={pct} className={cn('h-2 w-full overflow-hidden rounded-full bg-border', className)} {...props}>
      <ProgressPrimitive.Indicator className={cn('h-full rounded-full transition-[width] duration-500', { brand: 'bg-primary', electric: 'bg-chart', petrol: 'bg-ribbon', danger: 'bg-error' }[tone])} style={{ width: pct + '%' }} />
    </ProgressPrimitive.Root>
  );
}
