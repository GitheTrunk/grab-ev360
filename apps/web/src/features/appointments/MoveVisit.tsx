import { useState } from 'react';
import { api, dateTime, type DealerDesk } from '@/api';
import { useT } from '@/app/providers/Language';
import { ConfirmDialog } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { useAction } from '@/hooks/useAction';
import { clockOf, dateOf, dayName } from '@/lib/dates';
import type { Appointment } from './rows';

/** Figma "Reschedule appointment": only times that are open and free. */
export function MoveVisit({ desk, appointment, who, close, onDone }: { desk: DealerDesk; appointment: Appointment; who: string; close: () => void; onDone: (desk: DealerDesk) => void }) {
  const t = useT();
  const act = useAction();
  const free = desk.times.filter((x) => !x.booked && Date.parse(x.at) > Date.now());
  const days = [...new Set(free.map((x) => dateOf(x.at)))];
  const [day, setDay] = useState(days[0] ?? '');
  const times = free.filter((x) => dateOf(x.at) === day);
  const [picked, setPicked] = useState('');
  const time = times.find((x) => x.id === picked) ?? times[0];
  return (
    <ConfirmDialog open title={t('Change the time')} text={time ? t('The driver sees the new time in the app.') : t('Open a time first. Then you can move this appointment.')} confirm={t('Save the new time')} cancel={t('Cancel')} busy={act.busy} ready={!!time}
      onOpenChange={close} onConfirm={async () => { const next = await act.run(() => api.moveVisit(appointment.visit.id, time.id)); if (next) onDone(next); }}>
      <SummaryList><SummaryRow label={t('Driver')} value={who} /><SummaryRow label={t('Time now')} value={dateTime(appointment.at)} /></SummaryList>
      {time ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('New date')}>{(control) => <Select value={day} onValueChange={(next) => { setDay(next); setPicked(''); }}><SelectTrigger {...control}><SelectValue /></SelectTrigger><SelectContent>{days.map((x) => <SelectItem key={x} value={x}>{dayName(x)}</SelectItem>)}</SelectContent></Select>}</Field>
          <Field label={t('New time')}>{(control) => <Select value={time.id} onValueChange={setPicked}><SelectTrigger {...control}><SelectValue /></SelectTrigger><SelectContent>{times.map((x) => <SelectItem key={x.id} value={x.id}>{clockOf(x.at)}</SelectItem>)}</SelectContent></Select>}</Field>
        </div>
      ) : <EmptyState title={t('No open times now')} />}
    </ConfirmDialog>
  );
}
