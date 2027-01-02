import { ShieldCheck } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { money } from '@/api';
import { CheckList } from '@/components/common/CheckList';
import { Notice } from '@/components/ui/notice';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card, CardTitle } from '@/components/ui/card';

export type PayMethod = 'earnings' | 'khqr';

const SAFETY: Record<PayMethod, string[]> = {
  earnings: ['Only you can confirm, with your PIN', 'Three wrong PINs stop the payment', 'Only checked dealers can receive money'],
  khqr: ['The code works once, for 10 minutes', 'The amount is locked inside the code', 'We check with the bank that it is paid'],
};

/** What to pay, how to pay it, and how the money is protected. */
export function PayMethods({ amount, what, note, value, onChange }: { amount: number; what: string; note?: string; value: PayMethod; onChange: (method: PayMethod) => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <Card tone="mint" className="gap-1">
        <p className="type-body-medium text-forest">{what}</p>
        <p className="type-figure text-forest tabular-nums">{money(amount, true)}</p>
        {note && <p>{note}</p>}
      </Card>
      <h2 id="pay-how" className="type-h2">{t('How do you want to pay?')}</h2>
      <OptionGroup aria-labelledby="pay-how" value={value} onValueChange={(next) => onChange(next as PayMethod)}>
        <OptionCard value="earnings" title={t('From my earnings')} detail={t('You confirm with your PIN')} />
        <OptionCard value="khqr" title="KHQR" detail={t('Pay with any Cambodian bank app')} />
      </OptionGroup>
      <Card>
        <CardTitle className="flex items-center gap-2"><ShieldCheck aria-hidden className="size-6 text-primary-text" />{t('How we protect your money')}</CardTitle>
        <CheckList items={SAFETY[value].map((text) => ({ text: t(text) }))} />
      </Card>
      <Notice tone="warning">{t('Never pay cash to a person or send your PIN to anyone.')}</Notice>
    </div>
  );
}

export type ReceiptStatus = 'held' | 'sent' | 'returned';
const STATUS: Record<ReceiptStatus, [string, BadgeTone]> = { held: ['Held', 'warning'], sent: ['Sent', 'success'], returned: ['Returned', 'error'] };

export function PaymentStatus({ status }: { status: ReceiptStatus }) {
  const t = useT();
  return <StatusBadge tone={STATUS[status][1]}>{t(STATUS[status][0])}</StatusBadge>;
}

export function ReceiptCard({ reference, status, amount, what, date }: { reference: string; status: ReceiptStatus; amount: number; what: string; date: string }) {
  const t = useT();
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="break-all">{t('Receipt {number}', { number: reference })}</CardTitle><PaymentStatus status={status} /></div>
      <SummaryList>
        <SummaryRow label={t('Paid')} value={money(amount, true)} />
        <SummaryRow label={t('For')} value={what} />
        <SummaryRow label={t('Date')} value={date} />
      </SummaryList>
    </Card>
  );
}
