import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva('type-caption-medium inline-flex min-h-6 w-fit shrink-0 items-center justify-center rounded-full px-2 [overflow-wrap:normal]', {
  variants: {
    tone: {
      neutral: 'bg-disabled text-text',
      brand: 'bg-primary-soft text-primary-text',
      warning: 'bg-warning-soft text-warning-text',
      success: 'bg-success-soft text-success-text',
      error: 'bg-error-soft text-error-text',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

/** Figma "Status badge". Always holds a word: color alone does not say what a status means. */
export function StatusBadge({ className, tone, ...props }: ComponentProps<'span'> & { tone?: BadgeTone }) {
  return <span data-slot="status-badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}
