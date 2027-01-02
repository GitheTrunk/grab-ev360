import { Check, X } from '@/assets/icons';
import type { ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

const MARK = { done: 'bg-primary text-on-primary', stopped: 'bg-error text-on-primary', current: 'bg-surface inset-ring-2 inset-ring-primary-text', upcoming: 'bg-surface inset-ring-2 inset-ring-border-strong' } as const;

/** Figma "Timeline item": one step of the trade-in. Put the items in an <ol>. line is off for the last one. */
export function TimelineItem({ state, title, note, line = true }: { state: keyof typeof MARK; title: string; note?: ReactNode; line?: boolean }) {
  const t = useT();
  return (
    <li data-slot="timeline-item" aria-current={state === 'current' ? 'step' : undefined} className="flex gap-3">
      <span aria-hidden className="flex w-6 shrink-0 flex-col items-center">
        <span className={cn('grid size-6 shrink-0 place-items-center rounded-full', MARK[state])}>
          {state === 'done' ? <Check className="size-4" /> : state === 'stopped' ? <X className="size-4" /> : state === 'current' && <span className="size-2.5 rounded-full bg-primary-text" />}
        </span>
        {line && <span className={cn('w-0.5 flex-1', state === 'done' ? 'bg-primary' : 'bg-border')} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5 pb-4">
        <span className={cn('type-body-strong', state === 'upcoming' && 'text-text-2')}>{title}{state === 'done' && <span className="sr-only"> ({t('Done')})</span>}</span>
        {note && <span className="type-body text-text-2">{note}</span>}
      </span>
    </li>
  );
}
