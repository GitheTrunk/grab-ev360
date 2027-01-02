import { useState } from 'react';
import { useT } from '@/app/providers/Language';
import { found, TableTools } from '@/components/common/TableTools';
import { PlanTable } from './PlanTable';
import type { PlanItem, PlanStatus } from './rules';

/** Every repayment plan, for the staff who answer them. */
export function PlanList({ plans, onOpen }: { plans: PlanItem[]; onOpen: (plan: PlanItem) => void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | PlanStatus>('all');
  const shown = plans.filter((p) => (filter === 'all' || p.status === filter) && found(search, p.name, p.dealer));
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search plan or dealer')} label={t('Status')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['waiting', t('To approve')], ['approved', t('Approved')], ['change', t('Sent back')]]} />
      <PlanTable key={filter + search} view="staff" plans={shown} onOpen={onOpen} none={plans.length ? t('No matching plans.') : undefined} />
    </>
  );
}
