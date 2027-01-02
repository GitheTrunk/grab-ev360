import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const cardVariants = cva('min-w-0 rounded-card', {
  variants: {
    tone: {
      default: 'border border-border bg-surface',
      /** The number that matters most on the page. */
      mint: 'bg-mint',
      picked: 'border border-primary-text bg-surface',
      danger: 'bg-error-soft text-error-text',
    },
    pad: {
      default: 'flex flex-col gap-3 p-4',
      /** Dealer and staff pages on a computer. */
      wide: 'flex flex-col gap-4 p-4 md:p-6',
      none: 'overflow-hidden',
    },
  },
  defaultVariants: { tone: 'default', pad: 'default' },
});

/** The white box that holds a group of facts. Corner 16, padding 16, 12 between the lines. */
export function Card({ className, tone, pad, ...props }: ComponentProps<'div'> & VariantProps<typeof cardVariants>) {
  return <div data-slot="card" className={cn(cardVariants({ tone, pad }), className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 data-slot="card-title" className={cn('type-h3', className)} {...props} />;
}
