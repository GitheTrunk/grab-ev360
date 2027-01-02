import { CircleAlert, CircleCheck } from '@/assets/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const LOOK = { info: 'bg-primary-soft text-primary-text', warning: 'bg-warning-soft text-warning-text', error: 'bg-error-soft text-error-text' } as const;

/** Figma "Notice": a short message inside the page. An error is read out at once. */
export function Notice({ tone = 'info', children, className }: { tone?: keyof typeof LOOK; children: ReactNode; className?: string }) {
  const Icon = tone === 'info' ? CircleCheck : CircleAlert;
  return (
    <div data-slot="notice" role={tone === 'error' ? 'alert' : undefined} className={cn('flex items-start gap-3 rounded-button p-3', LOOK[tone], className)}>
      <Icon aria-hidden className="size-5 shrink-0" />
      <div className="type-body min-w-0 flex-1">{children}</div>
    </div>
  );
}
