import { ShieldCheck } from '@/assets/icons';
import type { DriverOffer } from '@ev360/contracts';
import { day, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { Notice } from '@/components/ui/notice';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { VehicleLine } from '@/components/common/VehicleLine';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckboxRow } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';

/** The dealer's offer. planned is the plan the driver saw before, so a change is said out loud. */
export function OfferReview({ offer: o, planned, lockedUntil }: { offer: DriverOffer; planned?: { monthly: number; months: number }; lockedUntil?: string }) {
  const t = useT();
  const same = planned && planned.monthly === o.monthly && planned.months === o.months;
  return (
    <div className="flex flex-col gap-4">
      {planned && (same
        ? <Notice tone="info">{t('The dealer confirmed your value. Your plan did not change.')}</Notice>
        : <Notice tone="warning">{t('Your plan changed. Before it was {amount} for {n} months.', { amount: money(planned.monthly, true), n: planned.months })}</Notice>)}
      <Card>
        <VehicleLine type={o.type} name={o.ev_model} detail={o.dealer} />
        <Separator />
        <SummaryList>
          <SummaryRow label={t('Price')} value={money(o.price)} />
          {o.tradein_value > 0 && <SummaryRow label={t('Your old vehicle')} value={`−${money(o.tradein_value)}`} />}
          {o.vehicle_loan > 0 && <SummaryRow label={t('Loan on your old vehicle, paid off')} value={`+${money(o.vehicle_loan)}`} />}
          {o.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={`−${money(o.cash_down)}`} />}
          <SummaryRow total label={t('You borrow')} value={money(o.balance)} />
        </SummaryList>
      </Card>
      <Card tone="mint" className="gap-1">
        <p className="type-body-medium text-forest">{t('Your plan')}</p>
        <p className="type-h1 text-forest tabular-nums">{t('{amount} a month', { amount: money(o.monthly, true) })}</p>
        <p>{t('{n} months, interest {fee} in total', { n: o.months, fee: money(o.total_fee, true) })}</p>
      </Card>
      {!o.affordable && <Notice tone="error">{t('This offer is above your safe limit, so you cannot accept it.')}</Notice>}
      {lockedUntil && (
        <div className="flex gap-3">
          <ShieldCheck aria-hidden className="size-6 shrink-0 text-primary-text" />
          <p><b className="block type-body-strong">{t('This price is locked')}</b><span className="text-text-2">{t('Nobody can change it until {date}.', { date: day(lockedUntil) })}</span></p>
        </div>
      )}
    </div>
  );
}

/** The terms in numbers and in simple words, then one tick box. The Agree button stays off until it is ticked. */
export function Agreement({ offer: o, firstDue, lastDue, agreed, onAgree }: { offer: DriverOffer; firstDue: string; lastDue: string; agreed: boolean; onAgree: (on: boolean) => void }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <h2 className="type-h1">{t('Read this before you agree')}</h2>
      <Card>
        <SummaryList>
          {o.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={money(o.cash_down)} />}
          <SummaryRow label={t('Every month')} value={money(o.monthly, true)} />
          <SummaryRow label={t('Number of payments')} value={o.months} />
          <SummaryRow label={t('First payment')} value={day(firstDue)} />
          <SummaryRow label={t('Last payment')} value={day(lastDue)} />
        </SummaryList>
        <Separator />
        <SummaryList>
          <SummaryRow label={t('Principal')} value={money(o.balance, true)} />
          <SummaryRow label={t('Interest, {n}% a month', { n: o.fee_pct / 12 })} value={money(o.total_fee, true)} />
          <SummaryRow total label={t('Total to pay')} value={money(o.cash_down + o.balance + o.total_fee, true)} />
        </SummaryList>
      </Card>
      <Card>
        <CardTitle>{t('In simple words')}</CardTitle>
        <CheckList items={['The price and the payment cannot go up', 'You can pay early and save interest', 'If a month is hard, ask for more time before the payment day', 'You pay nothing if you decline'].map((text) => ({ text: t(text) }))} />
      </Card>
      <CheckboxRow checked={agreed} onChange={onAgree}>{t('I read this and I agree to the plan.')}</CheckboxRow>
      <p className="type-caption text-text-2">{t('The lender has to approve these terms before they are final.')}</p>
    </div>
  );
}
