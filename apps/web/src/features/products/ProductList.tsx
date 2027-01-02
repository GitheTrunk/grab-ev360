import { useState } from 'react';
import type { PlanRecord } from '@ev360/contracts';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { STATE, stateOf } from './products';

type Filter = 'all' | 'on' | 'off' | 'archived';

export function ProductList({ products, onOpen }: { products: PlanRecord[]; onOpen: (p: PlanRecord) => void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = products.filter((p) => {
    const state = stateOf(p);
    const fits = filter === 'all' ? state !== 'archived' : filter === 'off' ? !['on', 'archived'].includes(state) : state === filter;
    return fits && found(search, p.name, p.code, p.dealer);
  });
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search name or code')} label={t('Status')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['on', t('On')], ['off', t('Not on')], ['archived', t('Archived')]]} />
      <DataTable key={filter + search} label={t('Repayment products')} rows={shown} rowKey={(p) => p.id} onOpen={onOpen} empty={<EmptyState title={t('No matching products.')} />} columns={[
        { label: t('Product'), cell: (p) => <>{p.name}<span className="type-caption block text-text-2">{[p.code, t('version {n}', { n: p.version })].filter(Boolean).join(' · ')}</span></> },
        { label: t('Made by'), wide: true, cell: (p) => p.dealer ?? 'EV360' },
        { label: t('Vehicle'), cell: (p) => p.types.map((x) => t(TYPE_NAME[x])).join(', ') },
        { label: t('Months'), cell: (p) => p.terms.join(', ') },
        { label: t('Interest a year'), end: true, cell: (p) => `${p.fee_pct}%` },
        { label: t('Loan amount'), end: true, wide: true, cell: (p) => `${money(p.min_balance)} – ${money(p.max_balance)}` },
        { label: t('Most of earnings'), end: true, cell: (p) => `${p.share_pct}%` },
        { label: t('Status'), cell: (p) => { const [word, tone] = STATE[stateOf(p)]; return <StatusBadge tone={tone}>{t(word)}</StatusBadge>; } },
      ]} />
    </>
  );
}
