import { dateTime, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PaymentStatus, type ReceiptStatus } from './SafePayment';

export interface DealerPayment { reference: string; driver: string; ev: string; amount: number; date: string; status: ReceiptStatus }

export function DealerPayments({ payments }: { payments: DealerPayment[] }) {
  const t = useT();
  const sum = (status: ReceiptStatus) => money(payments.filter((p) => p.status === status).reduce((n, p) => n + Math.round(p.amount * 100), 0) / 100, true);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <KpiCard label={t('Held by EV360')} value={sum('held')} note={t('You get it after the driver has the EV')} />
        <KpiCard label={t('Sent to you')} value={sum('sent')} />
      </div>
      <DataTable
        label={t('Payments')}
        rows={payments}
        rowKey={(p) => p.reference}
        empty={<EmptyState title={t('No payments yet')} />}
        columns={[
          { label: t('Receipt'), cell: (p) => p.reference },
          { label: t('Driver'), cell: (p) => p.driver },
          { label: 'EV', cell: (p) => p.ev },
          { label: t('Date'), cell: (p) => dateTime(p.date) },
          { label: t('Status'), cell: (p) => <PaymentStatus status={p.status} /> },
          { label: t('Amount'), end: true, cell: (p) => money(p.amount, true) },
        ]}
      />
    </div>
  );
}
