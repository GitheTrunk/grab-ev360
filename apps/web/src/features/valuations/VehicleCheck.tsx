import { useState } from 'react';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { ConfirmDialog } from '@/components/ui/alert';
import { Field, Input } from '@/components/ui/field';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckboxRow } from '@/components/ui/checkbox';

const CHECKS = ['The papers match the vehicle and the driver', 'There is no unpaid loan on the vehicle', 'The engine starts and runs well', 'The body and wheels are in fair condition'];

/** Four checks with the driver, then the value. The offer goes out after one more question, because the value cannot change later. */
export function VehicleCheck({ estimate, plan, busy, onApprove }: { estimate: { from: number; to: number } | null; plan?: string; busy?: boolean; onApprove: (value: number) => void }) {
  const t = useT();
  const [ticked, setTicked] = useState<string[]>([]);
  const [value, setValue] = useState('');
  const [asking, setAsking] = useState(false);
  const all = ticked.length === CHECKS.length;
  const amount = Number(value);
  const wrong = value !== '' && !(amount >= 0 && amount <= 100_000);
  const far = estimate && value !== '' && !wrong && (amount < estimate.from || amount > estimate.to);
  return (
    <Card pad="wide">
      <div><CardTitle className="type-h2">{t('Check the vehicle')}</CardTitle><p className="text-text-2">{t('Do this with the driver.')}</p></div>
      <div>{CHECKS.map((text) => <CheckboxRow key={text} checked={ticked.includes(text)} disabled={busy} onChange={(on) => setTicked(on ? [...ticked, text] : ticked.filter((x) => x !== text))}>{t(text)}</CheckboxRow>)}</div>
      <Field label={t('Final value ($)')} error={wrong ? t('Write a value from $0 to $100,000.') : undefined}
        help={!all ? t('Tick the four checks first.') : far ? t('This is outside the estimate, {from} to {to}. Tell the driver why.', { from: money(estimate.from), to: money(estimate.to) }) : estimate ? t('The estimate is {from} to {to}.', { from: money(estimate.from), to: money(estimate.to) }) : undefined}>
        {(control) => <Input {...control} type="number" inputMode="decimal" min={0} max={100000} step="0.01" disabled={!all || busy} value={value} onChange={(e) => setValue(e.target.value)} />}
      </Field>
      <div className="flex justify-end"><Button size="m" disabled={!all || value === '' || wrong} busy={busy} onClick={() => setAsking(true)}>{t('Approve and send offer')}</Button></div>
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={t('Approve this trade-in?')} confirm={t('Approve and send')} busy={busy} text={t('The driver gets your offer. You cannot change the value after this.')} onConfirm={() => { setAsking(false); onApprove(amount); }}>
        <SummaryList><SummaryRow total label={t('Value')} value={money(amount, true)} />{plan && <SummaryRow label={t('Plan')} value={plan} />}</SummaryList>
      </ConfirmDialog>
    </Card>
  );
}
