import { useState } from 'react';
import { ChevronLeft, ChevronRight } from '@/assets/icons';
import { api, dayToday, type DealerDesk } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAction } from '@/hooks/useAction';
import { clockOf, dateOf, dayName, plusDays } from '@/lib/dates';
import { cn } from '@/lib/utils';

const HOURS = ['9:00', '11:00', '14:00', '16:00'];
const LAST_WEEK = 7;
const minutes = (hour: string) => { const [h, m] = hour.split(':').map(Number); return h * 60 + m; };
const SLOT = {
  open: ['Open', 'border-primary-text bg-primary-soft text-primary-text'],
  booked: ['Booked', 'border-transparent bg-forest text-on-primary dark:bg-header'],
  closed: ['Closed', 'border-border bg-surface text-text-2'],
} as const;

/** One week of the dealer's times. Tap a time to open or close it. A booked time cannot be closed here. */
export function OpenTimes({ desk, canManage, onDone }: { desk: DealerDesk; canManage: boolean; onDone: (next: DealerDesk) => void }) {
  const t = useT();
  const act = useAction();
  const [week, setWeek] = useState(0);
  const first = plusDays(dayToday(), 1 + week * 7);
  const days = Array.from({ length: 7 }, (_, i) => plusDays(first, i));
  const times = desk.times.filter((x) => days.includes(dateOf(x.at)));
  const hours = [...new Set([...HOURS, ...times.map((x) => clockOf(x.at))])].sort((a, b) => minutes(a) - minutes(b));
  const find = (day: string, hour: string) => times.find((x) => dateOf(x.at) === day && clockOf(x.at) === hour);
  async function toggle(day: string, hour: string) {
    const open = find(day, hour);
    const next = await act.run(() => (open ? api.closeTime(open.id) : api.openTime(`${day}T${hour.padStart(5, '0')}:00+07:00`)));
    if (next) onDone(next);
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button size="icon" variant="ghost" aria-label={t('The week before')} disabled={week === 0} onClick={() => setWeek(week - 1)}><ChevronLeft aria-hidden /></Button>
        <p className="type-h3">{dayName(days[0])} – {dayName(days[6])}</p>
        <Button size="icon" variant="ghost" aria-label={t('The next week')} disabled={week === LAST_WEEK} onClick={() => setWeek(week + 1)}><ChevronRight aria-hidden /></Button>
      </div>
      <Card pad="wide">
        <p className="type-body text-text-2">{t('Drivers can book only the open times. Tap a time to open or close it.')}</p>
        <div className="flex flex-col gap-4 sm:gap-2">
          {days.map((day) => (
            <div key={day} role="group" aria-label={dayName(day)} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span className="type-body-strong sm:w-28">{dayName(day)}</span>
              <div className="grid flex-1 gap-2" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
                {hours.map((hour) => {
                  const time = find(day, hour);
                  const state = time ? (time.booked ? 'booked' : 'open') : 'closed';
                  return (
                    <button key={hour} type="button" disabled={state === 'booked' || !canManage} aria-pressed={state !== 'closed'} onClick={() => void toggle(day, hour)} className={cn('min-h-12 rounded-field border disabled:opacity-100', SLOT[state][1])}>
                      <span className="type-body-strong block tabular-nums">{hour}</span><span className="type-caption block">{t(SLOT[state][0])}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
