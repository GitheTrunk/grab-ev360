import { ChevronLeft, ChevronRight } from '@/assets/icons';
import { dayToday } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { dayName, plusDays } from '@/lib/dates';
import { cn } from '@/lib/utils';

export type CalendarTone = 'brand' | 'warning' | 'neutral' | 'error';
export interface CalendarItem { id: string; day: string; time: string; label: string; tone: CalendarTone }
const TONE: Record<CalendarTone, string> = { brand: 'bg-primary-soft text-primary-text', warning: 'bg-warning-soft text-warning-text', neutral: 'bg-disabled text-text', error: 'bg-error-soft text-error-text' };
const DOT: Record<CalendarTone, string> = { brand: 'bg-primary-text', warning: 'bg-warning', neutral: 'bg-text-2', error: 'bg-error' };

/** The month of the Figma "Appointments" page. Each day is a button. On a phone a day shows dots instead of words. */
export function MonthCalendar({ month, onMonth, selected, onSelect, items }: { /** YYYY-MM */ month: string; onMonth: (month: string) => void; selected: string; onSelect: (day: string) => void; items: CalendarItem[] }) {
  const t = useT();
  const first = month + '-01';
  const before = (new Date(first).getUTCDay() + 6) % 7; // Monday is the first day.
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((before + length) / 7) * 7 }, (_, i) => plusDays(first, i - before));
  const today = dayToday();
  const week = cells.slice(0, 7);
  return (
    <section aria-label={t('Calendar')} className="min-w-0">
      <div className="flex items-center gap-1 pb-3">
        <h2 aria-live="polite" className="type-h2 min-w-0 flex-1">{dayName(first, { month: 'long', year: 'numeric' })}</h2>
        {month !== today.slice(0, 7) && <Button size="m" variant="ghost" onClick={() => { onMonth(today.slice(0, 7)); onSelect(today); }}>{t('Today')}</Button>}
        <Button size="icon" variant="ghost" aria-label={t('The month before')} onClick={() => onMonth(plusDays(first, -1).slice(0, 7))}><ChevronLeft aria-hidden /></Button>
        <Button size="icon" variant="ghost" aria-label={t('The next month')} onClick={() => onMonth(plusDays(first, 31).slice(0, 7))}><ChevronRight aria-hidden /></Button>
      </div>
      <div aria-hidden className="grid grid-cols-7">{week.map((day) => <span key={day} className="type-caption-medium truncate pb-2 text-center text-text-2 md:text-left">{dayName(day, { weekday: 'short' })}</span>)}</div>
      <div className="grid grid-cols-7 border-t border-l border-border">
        {cells.map((day) => {
          if (day.slice(0, 7) !== month) return <span key={day} className="min-h-14 border-r border-b border-border bg-surface md:min-h-26" />;
          const mine = items.filter((x) => x.day === day);
          const name = dayName(day, { weekday: 'long', day: 'numeric', month: 'long' });
          return (
            <button key={day} type="button" aria-label={mine.length ? t('{day}: {n} appointments', { day: name, n: mine.length }) : name} aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined} onClick={() => onSelect(day)}
              className={cn('flex min-h-14 min-w-0 flex-col items-center gap-1 border-r border-b border-border p-1.5 md:min-h-26 md:items-stretch', day === selected ? 'bg-primary-soft inset-ring-2 inset-ring-primary-text' : 'bg-surface hover:bg-bg')}>
              <span className={cn('type-caption-medium grid h-6 min-w-6 place-items-center rounded-full tabular-nums md:self-start', day === today && 'bg-primary-text text-surface')}>{Number(day.slice(8))}</span>
              <span className="flex gap-1 md:hidden">{mine.slice(0, 3).map((x) => <span key={x.id} className={cn('size-1.5 rounded-full', DOT[x.tone])} />)}</span>
              {mine.slice(0, 2).map((x) => <span key={x.id} className={cn('type-caption hidden truncate rounded-field px-1.5 py-0.5 text-left md:block', TONE[x.tone])}>{x.time} <span className="hidden xl:inline">{x.label}</span></span>)}
              {mine.length > 2 && <span className="type-caption hidden text-left text-text-2 md:block">{t('{n} more', { n: mine.length - 2 })}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
