import { dateTime, recordDate, type AdminView } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { TodoList, type Todo } from '@/components/common/TodoList';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { summary } from '@/features/admin/AuditLog';
import { PARTS } from '@/features/settings/DashboardSettings';
import { NothingOn } from '@/features/settings/NothingOn';
import { Reports } from '@/features/reports/Reports';
import { cn } from '@/lib/utils';
import type { AdminPage } from './AdminDashboard';

type TradeIn = AdminView['requests'][number];
const STAGE: Record<TradeIn['stage'], [string, BadgeTone]> = {
  new: ['New', 'neutral'],
  requested: ['Waiting for the dealer', 'warning'],
  accepted: ['Offer accepted', 'brand'],
  handover: ['Pickup booked', 'brand'],
  completed: ['Done', 'success'],
  cancelled: ['Closed', 'neutral'],
};

const OFFERED: [string, BadgeTone] = ['Waiting for the driver', 'brand'];

/** What waits for staff, and a short look at the whole system. Staff only look at trade-ins here: the dealer does the work. */
export function AdminOverview({ hidden, view, todos, go }: { /** The parts this person switched off. */ hidden: string[]; view: AdminView; todos: Todo[]; go: (page: AdminPage, id?: string) => void }) {
  const t = useT();
  const { totals } = view;
  const active = view.dealers.filter((d) => d.access !== 'blocked').length;
  const blocked = view.dealers.length - active;
  const on = (part: string) => !hidden.includes(part);
  if (!Object.keys(PARTS.admin).some(on)) return <NothingOn onOpen={() => go('settings')} />;
  return (
    <>
      {on('numbers') && <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5 [&>*:last-child]:col-span-2 xl:[&>*:last-child]:col-span-1">
        <KpiCard label={t('Plans to approve')} value={todos.length} note={t('{n} plans in all', { n: view.products.length })} />
        <KpiCard label={t('Trade-ins')} value={totals.requests} note={t('{n} wait for a dealer', { n: totals.waiting })} />
        <KpiCard label={t('EVs handed over')} value={totals.completed} note={t('{n} offers accepted', { n: totals.accepted })} />
        <KpiCard label={t('Dealers')} value={active} note={blocked ? t('{n} blocked', { n: blocked }) : t('All can sign in')} />
        <KpiCard label={t('Drivers')} value={view.users.filter((u) => u.role === 'driver' && u.active).length} />
      </div>}
      {(on('todo') || on('activity')) && <div className={cn('grid items-start gap-4 xl:gap-6', on('todo') && on('activity') && 'lg:grid-cols-2')}>
        {on('todo') && <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><SectionHeader>{t('To do')}</SectionHeader></div><Button size="m" variant="secondary" onClick={() => go('approvals')}>{t('See all')}</Button></div>
          <TodoList items={todos} limit={5} />
        </section>}
        {on('activity') && <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><SectionHeader>{t('Latest activity')}</SectionHeader></div><Button size="m" variant="secondary" onClick={() => go('activity')}>{t('See all')}</Button></div>
          {view.events.length ? (
            <Card className="gap-0 divide-y divide-border py-1">
              {view.events.slice(0, 5).map((e) => <div key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-3"><span className="type-body-medium">{summary(e, t)}</span><time dateTime={e.created_at} className="type-caption text-text-2">{recordDate(e.created_at)}</time></div>)}
            </Card>
          ) : <Card><EmptyState title={t('Nothing has happened yet')} /></Card>}
        </section>}
      </div>}
      {on('reports') && <Reports />}
      {on('requests') && <section className="flex min-w-0 flex-col gap-3">
        <SectionHeader>{t('Latest trade-ins')}</SectionHeader>
        <DataTable label={t('Latest trade-ins')} rows={view.requests.slice(0, 20)} pageSize={5} rowKey={(r) => r.id} empty={<EmptyState title={t('No trade-ins yet')} />} columns={[
          { label: t('Driver'), cell: (r) => r.driver },
          { label: t('Trade in'), cell: (r) => r.vehicle ?? t('No trade-in') },
          { label: 'EV', cell: (r) => r.ev ?? '–' },
          { label: t('Dealer'), cell: (r) => r.dealer ?? '–' },
          { label: t('Sent'), cell: (r) => dateTime(r.created_at) },
          { label: t('Status'), cell: (r) => { const [word, tone] = r.stage === 'requested' && r.offers ? OFFERED : STAGE[r.stage]; return <StatusBadge tone={tone}>{t(word)}</StatusBadge>; } },
        ]} />
      </section>}
    </>
  );
}
