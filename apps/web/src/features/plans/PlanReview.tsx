import { useState } from 'react';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { ConfirmDialog } from '@/components/ui/alert';
import { Field, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { planChecks, type PlanItem } from './rules';

/** Staff read what the dealer wrote, see the system checks, and give one answer. They cannot edit the plan. */
export function PlanReview({ plan: p, busy, onApprove, onSendBack }: { plan: PlanItem; busy?: boolean; onApprove: () => void; onSendBack: (reason: string) => void }) {
  const t = useT();
  const [asking, setAsking] = useState<'approve' | 'back' | null>(null);
  const [reason, setReason] = useState('');
  const checks = planChecks(p);
  const pass = checks.every((c) => c.ok);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_27.5rem]">
      <Card pad="wide">
        <CardTitle className="type-h2">{t('What the dealer wrote')}</CardTitle>
        <SummaryList>
          <SummaryRow label={t('Dealer')} value={p.dealer} />
          <SummaryRow label={t('Vehicle')} value={p.types.map((x) => t(TYPE_NAME[x])).join(', ')} />
          <SummaryRow label={t('Months')} value={p.terms.join(', ')} />
          <SummaryRow label={t('Interest a month')} value={`${p.fee_pct / 12}%`} />
          <SummaryRow label={t('Money at the start')} value={t('{n}% of the EV price', { n: p.min_down_pct })} />
          <SummaryRow label={t('Lowest earnings')} value={t('{amount} a month', { amount: money(p.min_earn_month) })} />
          <SummaryRow label={t('Months of driving')} value={p.min_months_driving} />
          <SummaryRow label={t('Most the driver pays')} value={t('{n}% of earnings', { n: p.share_pct })} />
          <SummaryRow label={t('Smallest payment a day')} value={money(p.smallest, true)} />
          <SummaryRow label={t('Take nothing under')} value={t('{amount} a day', { amount: money(p.nothing_under, true) })} />
        </SummaryList>
      </Card>
      <div className="flex flex-col gap-4">
        <Card pad="wide"><CardTitle>{t('Checks by the system')}</CardTitle><CheckList items={checks.map((c) => ({ ok: c.ok, text: t(c.text) }))} /></Card>
        {p.status === 'waiting' ? (
        <Card pad="wide">
          <CardTitle>{t('Your answer')}</CardTitle>
          <p className="text-text-2">{t(pass ? 'Drivers can see the plan after you approve it.' : 'This plan breaks a rule, so it cannot be approved.')}</p>
          <Button block size="m" disabled={!pass} busy={busy} onClick={() => setAsking('approve')}>{t('Approve')}</Button>
          <Button block size="m" variant="secondary" disabled={busy} onClick={() => setAsking('back')}>{t('Send back')}</Button>
        </Card>
        ) : <Notice tone={p.status === 'approved' ? 'info' : 'warning'}>{t(p.status === 'approved' ? 'Drivers can choose this plan.' : 'The dealer has to change this plan first.')}{p.note && <span className="block">“{p.note}”</span>}</Notice>}
      </div>
      <ConfirmDialog open={asking === 'approve'} onOpenChange={() => setAsking(null)} title={t('Approve this plan?')} text={t('Drivers can choose it at once.')} confirm={t('Approve')} onConfirm={() => { setAsking(null); onApprove(); }}>
        <SummaryList><SummaryRow label={t('Plan')} value={p.name} /><SummaryRow label={t('Dealer')} value={p.dealer} /></SummaryList>
      </ConfirmDialog>
      <ConfirmDialog open={asking === 'back'} onOpenChange={() => setAsking(null)} title={t('Send the plan back')} text={t('The dealer reads this and changes the plan.')} confirm={t('Send back')} ready={!!reason.trim()} onConfirm={() => { setAsking(null); onSendBack(reason.trim()); }}>
        <Field label={t('What should the dealer change?')} help={t('Write at least one sentence.')}>{(control) => <Textarea {...control} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </ConfirmDialog>
    </div>
  );
}
