import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { TYPE_NAME } from '@/components/vehicleTypes';
import type { PlanItem, PlanStatus } from './rules';

const WORD: Record<'dealer' | 'staff', Record<PlanStatus, [string, BadgeTone]>> = {
  dealer: { waiting: ['Waiting for staff', 'warning'], approved: ['Approved', 'success'], change: ['Change needed', 'error'] },
  staff: { waiting: ['To approve', 'warning'], approved: ['Approved', 'success'], change: ['Sent back', 'error'] },
};

/** The same plans for the dealer who writes them and for the staff who approve them. */
export function PlanTable({ plans, view, onOpen, none }: { plans: PlanItem[]; /** Instead of the usual words when there is nothing to show. */ none?: string; view: 'dealer' | 'staff'; onOpen: (plan: PlanItem) => void }) {
  const t = useT();
  return (
    <DataTable
      label={t('Repayment plans')}
      rows={plans}
      rowKey={(p) => p.id}
      onOpen={onOpen}
      empty={<EmptyState title={none ?? t('No repayment plans yet')} />}
      columns={[
        { label: t('Plan'), cell: (p) => p.name },
        ...(view === 'staff' ? [{ label: t('Dealer'), cell: (p: PlanItem) => p.dealer }] : []),
        { label: t('Vehicle'), cell: (p) => p.types.map((x) => t(TYPE_NAME[x])).join(', ') },
        { label: t('Months'), cell: (p) => p.terms.join(', ') },
        { label: t('Interest a month'), cell: (p) => `${p.fee_pct / 12}%` },
        { label: t('Money at the start'), cell: (p) => `${p.min_down_pct}%` },
        { label: t('Status'), cell: (p) => <StatusBadge tone={WORD[view][p.status][1]}>{t(WORD[view][p.status][0])}</StatusBadge> },
      ]}
    />
  );
}
