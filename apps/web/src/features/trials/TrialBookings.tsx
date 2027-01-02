import { useState } from 'react';
import { api, dateTime, type Booking, type DealerDesk, type InventoryView, type Unit } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert, ConfirmDialog } from '@/components/ui/alert';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { CircleCheck } from '@/assets/icons';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Notice } from '@/components/ui/notice';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { useAction } from '@/hooks/useAction';
import { cn } from '@/lib/utils';

export type TrialState = 'coming' | 'active' | 'done';
const STATE: Record<TrialState, [string, BadgeTone]> = { coming: ['Booked', 'success'], active: ['Active trial', 'brand'], done: ['Completed', 'neutral'] };
export const trialState = (b: Pick<Booking, 'start' | 'end'>): TrialState => Date.parse(b.start) > Date.now() ? 'coming' : Date.parse(b.end) > Date.now() ? 'active' : 'done';
type Trial = Booking & { unit: Unit; number: string };
const ORDER: TrialState[] = ['active', 'coming', 'done'];

/** Every unit of one EV with its booked days, two weeks around the chosen trial. */
function Units({ trial, all, units }: { trial: Trial; all: Trial[]; units: Unit[] }) {
  const t = useT();
  const from = Date.parse(trial.start) - 3 * 86_400_000;
  const at = (time: string) => Math.max(0, Math.min(100, ((Date.parse(time) - from) / (14 * 86_400_000)) * 100));
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <p className="type-body-medium">{t('{model}, vehicles and dates', { model: trial.unit.model })}</p>
      {units.filter((u) => u.evId === trial.unit.evId).map((unit) => (
        <div key={unit.id} className="flex items-center gap-2">
          <span className="type-caption w-20 shrink-0 truncate text-text-2" title={unit.serial}>{unit.serial}</span>
          <span className="relative block h-7 min-w-0 flex-1 overflow-hidden rounded-field bg-bg">
            {all.filter((b) => b.unitId === unit.id && at(b.end) > 0 && at(b.start) < 100).map((b) => (
              <span key={b.id} title={`${dateTime(b.start)} – ${dateTime(b.end)}`} style={{ left: at(b.start) + '%', width: at(b.end) - at(b.start) + '%' }} className={cn('absolute inset-y-0 rounded-field', b.id === trial.id ? 'bg-primary' : 'bg-text-disabled')}><span className="sr-only">{dateTime(b.start)} – {dateTime(b.end)}</span></span>
            ))}
          </span>
        </div>
      ))}
      <p className="type-caption flex items-start gap-2 text-text-2"><CircleCheck aria-hidden className="size-4.5 shrink-0 text-primary-text" />{t('Booked days are closed for other drivers.')}</p>
    </div>
  );
}

/** Figma "Free trial bookings": the list, and the chosen booking next to it. */
export function TrialBookings({ desk, data, canManage, open, onOpen, onDone }: { desk: DealerDesk; data: InventoryView; canManage: boolean; open?: string; onOpen: (id: string) => void; onDone: (desk: DealerDesk) => void }) {
  const t = useT();
  const act = useAction();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | TrialState>('all');
  const [asking, setAsking] = useState(false);
  const all = data.bookings.flatMap((b): Trial[] => {
    const unit = data.units.find((u) => u.id === b.unitId);
    return unit ? [{ ...b, unit, number: desk.visits.find((v) => v.id === b.id)?.number ?? '' }] : [];
  }).sort((a, b) => ORDER.indexOf(trialState(a)) - ORDER.indexOf(trialState(b)) || a.start.localeCompare(b.start));
  const shown = all.filter((b) => (filter === 'all' || trialState(b) === filter) && found(search, b.number, b.unit.model, b.unit.serial));
  const chosen = all.find((b) => b.id === open) ?? shown[0];
  const badge = (b: Trial) => { const [word, tone] = STATE[trialState(b)]; return <StatusBadge tone={tone}>{t(word)}</StatusBadge>; };
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search booking or EV')} label={t('Status')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['coming', t('Booked')], ['active', t('Active trial')], ['done', t('Completed')]]} />
      <div className={cn('grid items-start gap-4', chosen && 'xl:grid-cols-[minmax(0,1fr)_21rem]')}>
        <DataTable key={filter + search} label={t('Free trials')} rows={shown} rowKey={(b) => b.id} onOpen={(b) => onOpen(b.id)} empty={<EmptyState title={t(all.length ? 'No matching bookings.' : 'No free trials yet')} text={all.length ? undefined : t('Drivers can book a vehicle from the list below.')} />} columns={[
          { label: t('Booking'), cell: (b) => b.number },
          { label: 'EV', cell: (b) => b.unit.model },
          { label: t('Serial number'), cell: (b) => <span className="type-caption break-all text-text-2">{b.unit.serial}</span> },
          { label: t('The driver gets it'), cell: (b) => dateTime(b.start) },
          { label: t('Give it back'), cell: (b) => dateTime(b.end) },
          { label: t('Status'), cell: badge },
        ]} />
        {chosen && (
          <Card pad="wide" className={cn(open && 'order-first xl:order-none')} aria-label={t('Booking {id}', { id: chosen.number })} role="region">
            <div className="flex items-center justify-between gap-2"><CardTitle className="type-h2">{t('Booking {id}', { id: chosen.number })}</CardTitle>{badge(chosen)}</div>
            <SummaryList>
              <SummaryRow label="EV" value={chosen.unit.model} />
              <SummaryRow label={t('Serial number')} value={<span className="break-all">{chosen.unit.serial}</span>} />
              <SummaryRow label={t('The driver gets it')} value={dateTime(chosen.start)} />
              <SummaryRow label={t('Give it back')} value={dateTime(chosen.end)} />
            </SummaryList>
            {trialState(chosen) === 'coming' && <Notice>{t('Check the driving licence and the ID card before you give the vehicle.')}</Notice>}
            <Units trial={chosen} all={all} units={data.units} />
            {canManage && trialState(chosen) === 'coming' && <Button block size="m" variant="danger" onClick={() => setAsking(true)}>{t('Cancel this trial')}</Button>}
          </Card>
        )}
      </div>
      {asking && chosen && (
        <ConfirmDialog open danger busy={act.busy} onOpenChange={() => setAsking(false)} title={t('Cancel this trial?')} text={t('The driver sees in the app that you cancelled, and can book another day.')} confirm={t('Cancel this trial')} cancel={t('Keep the booking')}
          onConfirm={async () => { const next = await act.run(() => api.cancelTrial(chosen.id)); if (next) { setAsking(false); onDone(next); alert.success(t('The trial is cancelled.')); } }}>
          <SummaryList><SummaryRow label="EV" value={chosen.unit.model} /><SummaryRow label={t('The driver gets it')} value={dateTime(chosen.start)} /></SummaryList>
        </ConfirmDialog>
      )}
    </>
  );
}
