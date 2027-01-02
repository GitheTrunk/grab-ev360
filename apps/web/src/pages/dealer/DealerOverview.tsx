import { dayToday, money, type DealerDesk, type DealerRequest, type InventoryView } from '@/api';
import { useT } from '@/app/providers/Language';
import { TodoList, type Todo } from '@/components/common/TodoList';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { SectionHeader } from '@/components/ui/section-header';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { appointments } from '@/features/appointments/rows';
import { PaymentStatus } from '@/features/payments/SafePayment';
import { requestStep, TradeInTable } from '@/features/trade-in/TradeInTable';
import { trialState } from '@/features/trials/TrialBookings';
import { PARTS } from '@/features/settings/DashboardSettings';
import { NothingOn } from '@/features/settings/NothingOn';
import { cn } from '@/lib/utils';
import { dateOf } from '@/lib/dates';
import type { DealerPage } from './DealerPortal';

interface Props { /** The parts this person switched off. */ hidden: string[]; desk: DealerDesk; requests: DealerRequest[]; inventory: InventoryView | null; todos: Todo[]; canManage: boolean; /** A repair shop sells nothing. */ sells: boolean; go: (page: DealerPage, id?: string) => void }

/** Figma "Overview": the numbers, the newest trade-ins, the payments and what to do now. Every number comes from this dealer's own records. */
export function DealerOverview({ hidden, desk, requests, inventory, todos, canManage, sells, go }: Props) {
  const t = useT();
  const evs = desk.evs.filter((e) => e.shown);
  const empty = evs.filter((e) => !e.stock).length;
  const trials = (state: string) => inventory ? inventory.bookings.filter((b) => trialState(b) === state).length : '–';
  const check = requests.filter((r) => requestStep(r) === 'check').length;
  const today = appointments(desk).filter((a) => dateOf(a.at) === dayToday()).length;
  const todo = <section className="flex min-w-0 flex-col gap-3"><div className="flex min-h-10 items-center"><SectionHeader>{t('To do')}</SectionHeader></div><TodoList items={todos} /></section>;
  if (!sells) {
    return (
      <>
        <div className="grid gap-4 sm:grid-cols-2"><KpiCard label={t('Appointments today')} value={today} /><KpiCard label={t('Repairs booked')} value={desk.visits.filter((v) => v.kind === 'repair' && v.status === 'booked').length} /></div>
        {todo}
      </>
    );
  }
  const on = (part: string) => !hidden.includes(part);
  if (!Object.keys(PARTS.dealer).some(on)) return <NothingOn onOpen={() => go('settings')} />;
  return (
    <>
      {on('numbers') && <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5 [&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1">
        <KpiCard label={t('EVs for sale')} value={evs.length} note={[...new Set(evs.map((e) => e.type))].map((x) => t(TYPE_NAME[x])).join(', ')} />
        <KpiCard label={t('In stock')} value={evs.reduce((n, e) => n + e.stock, 0)} note={empty ? t('Out of stock: {n}', { n: empty }) : t('Every EV is in stock')} />
        <KpiCard label={t('Offers to send')} value={check} note={t('Check the vehicle first')} />
        <KpiCard label={t('Free trials booked')} value={trials('coming')} note={t('{n} driving now', { n: trials('active') })} />
        <KpiCard label={t('Appointments today')} value={today} />
      </div>}
      {on('requests') && <section className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1"><SectionHeader>{t('Trade-in offers')}</SectionHeader></div><Button size="m" variant="secondary" onClick={() => go('offers')}>{t('See all')}</Button>{canManage && <Button size="m" onClick={() => go('inventory', 'new')}>{t('Add an EV')}</Button>}</div>
        <TradeInTable requests={requests.slice(0, 5)} onOpen={(r) => go('offers', r.id)} />
      </section>}
      {(on('payments') || on('todo')) && <div className={cn('grid items-start gap-4 xl:gap-6', on('payments') && on('todo') && 'lg:grid-cols-[minmax(0,1fr)_22rem]')}>
        {on('payments') && <section className="order-last flex min-w-0 flex-col gap-3 lg:order-none">
          <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><SectionHeader>{t('Latest payments')}</SectionHeader></div><Button size="m" variant="secondary" onClick={() => go('payments')}>{t('See all')}</Button></div>
          {desk.payments.length ? (
            <Card className="gap-0 divide-y divide-border py-1">
              {desk.payments.slice(0, 4).map((p) => <div key={p.reference} className="flex items-center gap-3 py-3"><p className="min-w-0 flex-1"><span className="type-body-strong block">{p.driver}</span><span className="type-caption block text-text-2">{p.ev}</span></p><PaymentStatus status={p.status} /><span className="type-body-strong tabular-nums">{money(p.amount, true)}</span></div>)}
            </Card>
          ) : <Card><EmptyState title={t('No payments yet')} /></Card>}
        </section>}
        {on('todo') && todo}
      </div>}
    </>
  );
}
