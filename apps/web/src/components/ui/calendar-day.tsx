import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const STATE = { default: 'text-text', selected: 'bg-primary-text text-surface', range: 'bg-primary-soft text-primary-text', unavailable: 'text-text-disabled' } as const;

/** Figma "Calendar day". "range" shows the days of a free trial. */
export function CalendarDay({ state = 'default', className, ...props }: ComponentProps<'button'> & { state?: keyof typeof STATE }) {
  return <button data-slot="calendar-day" type="button" aria-pressed={state === 'selected'} disabled={state === 'unavailable'} className={cn('type-body-medium grid size-10 place-items-center rounded-field', STATE[state], className)} {...props} />;
}
