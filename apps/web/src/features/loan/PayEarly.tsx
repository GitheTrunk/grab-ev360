import { loanStatus, payEarly, type Loan } from '@ev360/shared';
import { useState } from 'react';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { Field, Input } from '@/components/ui/field';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';

/** Pay extra or pay everything. It shows what changes before the driver pays. */
export function PayEarly({ loan, paid, suggestion = 500, busy, onPay, onPayAll }: { loan: Loan; paid: number; suggestion?: number; busy?: boolean; onPay: (amount: number) => void; /** Opens the price of paying everything today. */ onPayAll: () => void }) {
  const t = useT();
  const { outstanding } = loanStatus(loan, paid);
  const offer = suggestion < outstanding ? suggestion : null;
  const [pick, setPick] = useState(offer ? 'some' : 'all');
  const [other, setOther] = useState('');
  const typed = Number(other);
  const wrong = pick === 'other' && other !== '' && !(typed >= 1 && typed < outstanding);
  const amount = pick === 'all' ? outstanding : pick === 'some' ? offer! : wrong ? 0 : typed || 0;
  const result = payEarly(loan, paid, amount);
  const before = loan.months - paid;
  return (
    <div className="flex flex-col gap-4">
      <h2 id="early" className="type-h1">{t('How much do you want to pay?')}</h2>
      <OptionGroup aria-labelledby="early" value={pick} onValueChange={setPick}>
        {offer && <OptionCard value="some" title={t('Pay {amount} more', { amount: money(offer) })} detail={t('Finish {n} months sooner', { n: payEarly(loan, paid, offer).months_sooner })} />}
        <OptionCard value="other" title={t('Another amount')} detail={t('From $1 to {amount}', { amount: money(outstanding, true) })} />
        <OptionCard value="all" title={t('Pay everything')} detail={t('Finish your loan today')} />
      </OptionGroup>
      {pick === 'other' && (
        <Field label={t('Amount ($)')} error={wrong ? t('Write an amount from $1 to {amount}.', { amount: money(outstanding, true) }) : undefined}>
          {(control) => <Input {...control} type="number" inputMode="decimal" min={1} max={outstanding} step="0.01" value={other} onChange={(e) => setOther(e.target.value)} />}
        </Field>
      )}
      <Card>
        <CardTitle>{t('What happens')}</CardTitle>
        <SummaryList>
          <SummaryRow label={t('Outstanding now')} value={money(outstanding, true)} />
          <SummaryRow label={t('After you pay')} value={money(result.outstanding_after, true)} />
          <SummaryRow label={t('Payments left')} value={amount > 0 ? t('{n}, was {before}', { n: result.months_left, before }) : before} />
        </SummaryList>
      </Card>
      {amount > 0 && (
        <Card tone="mint" className="gap-1">
          <p className="type-body-medium text-forest">{t('You save on interest')}</p>
          <p className="type-h1 text-forest tabular-nums">{t('About {amount}', { amount: money(result.interest_saved, true) })}</p>
        </Card>
      )}
      <p className="type-caption text-text-2">{t('An estimate. The lender has to agree to these rules.')}</p>
      {pick === 'all'
        ? <Button block onClick={onPayAll}>{t('See today’s price')}</Button>
        : <Button block busy={busy} disabled={amount <= 0} onClick={() => onPay(result.amount)}>{amount > 0 ? t('Pay {amount}', { amount: money(amount, true) }) : t('Choose an amount')}</Button>}
    </div>
  );
}
