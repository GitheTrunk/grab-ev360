import { useState } from 'react';
import { api, day, money, type AdminReport } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadState } from '@/components/ui/LoadState';
import { StatusBadge } from '@/components/ui/status-badge';
import { useLive } from '@/hooks/useLive';

type Loan = AdminReport['loans'][number];
type Filter = 'all' | 'late' | 'running' | 'done';
const stateOf = (x: Loan): Exclude<Filter, 'all'> => (!x.next_due ? 'done' : x.late ? 'late' : 'running');

/** Every loan and where it stands today. Staff only look: dealers and drivers record the payments. */
export function Loans() {
  const t = useT();
  const live = useLive((signal) => api.report({}, signal), 15_000);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  if (!live.data) return <LoadState error={live.error} retry={live.refresh} />;
  const { loans } = live.data;
  const shown = loans.filter((x) => (filter === 'all' || stateOf(x) === filter) && found(search, x.driver, x.dealer, x.ev, x.number, x.plan));
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search driver, dealer or EV')} label={t('Status')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['late', t('Overdue')], ['running', t('On time')], ['done', t('Finished')]]} />
      <DataTable key={filter + search} label={t('Loans')} rows={shown} rowKey={(x) => x.number} empty={<EmptyState title={t(loans.length ? 'No matching loans.' : 'No loans yet')} />} columns={[
        { label: t('Driver'), cell: (x) => <>{x.driver}<span className="type-caption block text-text-2">{x.number}</span></> },
        { label: 'EV', cell: (x) => <>{x.ev}<span className="type-caption block text-text-2">{x.dealer}</span></> },
        { label: t('Plan'), wide: true, cell: (x) => <>{x.plan}<span className="type-caption block text-text-2">{t('version {n}', { n: x.version })}</span></> },
        { label: t('Borrowed'), end: true, cell: (x) => money(x.borrowed, true) },
        { label: t('Still owed'), end: true, cell: (x) => money(x.outstanding, true) },
        { label: t('Payments'), end: true, cell: (x) => t('{n} of {total}', { n: x.paid_count, total: x.count }) },
        { label: t('Next payment'), cell: (x) => x.next_due ? <>{day(x.next_due)}<span className="type-caption block text-text-2 tabular-nums">{money(x.next_amount!, true)}</span></> : '–' },
        { label: t('Status'), cell: (x) => <StatusBadge tone={{ done: 'neutral', late: 'error', running: 'success' }[stateOf(x)] as 'neutral'}>{t({ done: 'Finished', late: 'Overdue', running: 'On time' }[stateOf(x)])}</StatusBadge> },
      ]} />
    </>
  );
}
