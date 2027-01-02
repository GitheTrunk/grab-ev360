import { useState } from 'react';
import { dayToday, type DealerDesk } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { MonthCalendar } from '@/components/common/MonthCalendar';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { alert } from '@/components/ui/alert';
import { clockOf, dateOf, dayName } from '@/lib/dates';
import { appointments, canMove, KIND, type Appointment } from './rows';
import { MoveVisit } from './MoveVisit';
import { OpenTimes } from './OpenTimes';

export const VIEWS = ['calendar', 'list', 'times'] as const;
export type AppointmentView = (typeof VIEWS)[number];
const VIEW_NAME: Record<AppointmentView, string> = { calendar: 'Calendar', list: 'List', times: 'Open times' };

interface Props { desk: DealerDesk; view: AppointmentView; canManage: boolean; who: (visit: Appointment['visit']) => string; onView: (view: AppointmentView) => void; onOpen: (appointment: Appointment) => void; onDone: (desk: DealerDesk) => void }

/** Figma "Appointments": vehicle checks, EV pickups, free trials and repairs as a calendar or a list, and the times drivers can book. */
export function Appointments({ desk, view, canManage, who, onView, onOpen, onDone }: Props) {
  const t = useT();
  const today = dayToday();
  const all = appointments(desk);
  // Open the calendar on the next day with a visit.
  const [day, setDay] = useState(() => { const next = all.find((a) => dateOf(a.at) >= today); return next ? dateOf(next.at) : today; });
  const [month, setMonth] = useState(day.slice(0, 7));
  const [past, setPast] = useState(false);
  const [moving, setMoving] = useState<Appointment>();
  const now = Date.now();
  const status = ({ visit, at }: Appointment): [string, BadgeTone] => visit.problem ? ['Problem', 'error'] : visit.status === 'done' ? ['Done', 'success'] : visit.status === 'ready' ? ['Ready', 'brand'] : Date.parse(at) < now ? ['Time has passed', 'warning'] : ['Booked', 'brand'];
  const badge = (a: Appointment) => { const [word, tone] = status(a); return <StatusBadge tone={tone}>{t(word)}</StatusBadge>; };
  const kind = (a: Appointment) => <StatusBadge tone={KIND[a.kind][1]}>{t(KIND[a.kind][0])}</StatusBadge>;
  const move = (a: Appointment, block?: boolean) => canManage && canMove(a) && <Button size="m" block={block} variant={block ? 'secondary' : 'ghost'} onClick={(event) => { event.stopPropagation(); setMoving(a); }}>{t('Change the time')}</Button>;
  const onDay = all.filter((a) => dateOf(a.at) === day);
  const free = desk.times.filter((x) => !x.booked && dateOf(x.at) === day && Date.parse(x.at) > now).length;
  const coming = all.filter((a) => dateOf(a.at) >= today);
  const listed = past ? all.filter((a) => dateOf(a.at) < today).reverse() : coming;
  return (
    <>
      <div role="group" aria-label={t('View')} className="flex flex-wrap gap-2">{VIEWS.map((x) => <Chip key={x} selected={x === view} onClick={() => onView(x)}>{t(VIEW_NAME[x])}</Chip>)}</div>
      {view === 'times' && <OpenTimes desk={desk} canManage={canManage} onDone={onDone} />}
      {view === 'calendar' && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] xl:gap-6">
          <MonthCalendar month={month} onMonth={setMonth} selected={day} onSelect={setDay} items={all.map((a) => ({ id: a.id, day: dateOf(a.at), time: clockOf(a.at), label: t(KIND[a.kind][2]), tone: a.visit.problem ? 'error' : KIND[a.kind][1] }))} />
          <Card pad="wide" className="lg:mt-13">
            <CardTitle className="type-h2" aria-live="polite">{dayName(day)}</CardTitle>
            {onDay.length ? (
              <ul className="flex flex-col gap-5">
                {onDay.map((a) => (
                  <li key={a.id} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2"><span className="type-h3 tabular-nums">{clockOf(a.at)}</span>{kind(a)}</div>
                    <div><p className="type-body-medium">{who(a.visit)}</p><p className="type-body text-text-2">{a.visit.vehicle || '–'}</p></div>
                    <div className="flex items-center justify-between gap-2"><span className="type-caption text-text-2">{t('Status')}</span>{badge(a)}</div>
                    <Button block size="m" variant={a.visit.status === 'done' ? 'secondary' : 'primary'} onClick={() => onOpen(a)}>{t('Open')}</Button>
                    {move(a, true)}
                  </li>
                ))}
              </ul>
            ) : <p className="type-body text-text-2">{t('No appointments on this day.')}</p>}
            {free > 0 && <p className="type-caption text-text-2">{t('{n} open times on this day.', { n: free })}</p>}
          </Card>
        </div>
      )}
      {view === 'list' && (
        <>
          <div role="group" aria-label={t('Date')} className="flex gap-2"><Chip selected={!past} onClick={() => setPast(false)}>{t('Coming')}</Chip><Chip selected={past} onClick={() => setPast(true)}>{t('Before')}</Chip></div>
          <DataTable key={String(past)} label={t('Appointments')} rows={listed} rowKey={(a) => a.id} onOpen={onOpen} empty={<EmptyState title={t('No appointments')} text={past ? undefined : t('Open some times, so drivers can book.')} />} columns={[
            { label: t('Date'), cell: (a) => dayName(dateOf(a.at)) },
            { label: t('Time'), cell: (a) => <span className="tabular-nums">{clockOf(a.at)}</span> },
            { label: t('Driver'), cell: (a) => who(a.visit) },
            { label: t('Type'), cell: kind },
            { label: t('Vehicle'), cell: (a) => a.visit.vehicle || '–' },
            { label: t('Status'), cell: badge },
            ...(canManage && !past ? [{ label: t('Change'), end: true, cell: (a: Appointment) => move(a) || '–' }] : []),
          ]} />
        </>
      )}
      {moving && <MoveVisit desk={desk} appointment={moving} who={who(moving.visit)} close={() => setMoving(undefined)} onDone={(next) => { const now = next.visits.find((x) => x.id === moving.visit.id); onDone(next); setMoving(undefined); if (now) { setDay(dateOf(now.at)); setMonth(dateOf(now.at).slice(0, 7)); } alert.success(t('The new time is saved.')); }} />}
    </>
  );
}
