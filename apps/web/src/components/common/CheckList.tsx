import { CircleAlert, CircleCheck } from '@/assets/icons';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type Check = { text: ReactNode; ok?: boolean };

/** Short facts with a tick. ok: false shows a warning sign instead. */
export function CheckList({ items, className }: { items: Check[]; className?: string }) {
  return (
    <ul className={cn('flex flex-col gap-3', className)}>
      {items.map(({ text, ok = true }, i) => {
        const Icon = ok ? CircleCheck : CircleAlert;
        return <li key={i} className="flex items-start gap-2"><Icon aria-hidden className={cn('mt-px size-4.5 shrink-0', ok ? 'text-primary-text' : 'text-warning-text')} /><span className="type-body min-w-0 flex-1">{text}</span></li>;
      })}
    </ul>
  );
}
