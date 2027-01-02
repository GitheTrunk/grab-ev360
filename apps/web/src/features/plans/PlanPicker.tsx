import type { EvChoice, Plan } from '@ev360/contracts';
import { WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { ChipGroup, ChipOption } from '@/components/ui/chip';
import { Notice } from '@/components/ui/notice';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

/** One plan is one product, one term and one amount at the start. */
export const planKey = (p: Plan) => [p.product_id, p.months, p.cash_down].join(':');

/** Only what the driver can pay, shortest first, then the least money at the start. The API has already checked the limit. */
export const payable = (plans: Plan[]) => plans.filter((p) => p.fits).sort((a, b) => a.cash_down - b.cash_down || a.months - b.months);

function PlanHero({ plan, best }: { plan: Plan; best: boolean }) {
  const t = useT();
  const limit = plan.cap * WORK_DAYS_PER_MONTH;
  return (
    <Card tone="mint">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="type-body-medium text-forest">{plan.cash_down > 0 ? t('{amount} at the start, then', { amount: money(plan.cash_down) }) : t('You pay')}</span>
        <StatusBadge tone={best ? 'success' : 'neutral'}>{t(best ? 'Best for you' : 'Longer plan')}</StatusBadge>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2 text-forest"><b className="type-figure tabular-nums">{money(plan.monthly, true)}</b><span className="text-text">{t('a month')}</span></p>
      <p>{t('For {n} months. About {amount} a working day.', { n: plan.months, amount: money(plan.daily, true) })}</p>
      <Progress aria-hidden value={limit ? (plan.monthly / limit) * 100 : 0} className="bg-white" />
      <p className="type-body-medium text-forest">{t('{left} under your {limit} safe limit', { left: money(Math.max(0, limit - plan.monthly), true), limit: money(limit, true) })}</p>
    </Card>
  );
}

/** Why a term is missing, in the driver's own numbers. */
export function HiddenTerms({ hidden }: { hidden: EvChoice['hidden'] }) {
  const t = useT();
  if (!hidden.length) return null;
  return (
    <Card className="gap-1">
      <CardTitle>{t('Why some months are missing')}</CardTitle>
      {hidden.map((x) => <span key={x.months} className="type-body text-text-2">{t('{n} months costs {amount} a month. Your safe limit is {limit}.', { n: x.months, amount: money(x.monthly, true), limit: money(x.limit, true) })}</span>)}
    </Card>
  );
}

/**
 * The repayment plan. Plans above the safe limit are not shown at all.
 * Give it every plan the API offers for this EV, and the key of the picked one.
 */
export function PlanPicker({ plans, hidden = [], value, onChange }: { plans: Plan[]; hidden?: EvChoice['hidden']; value: string | null; onChange: (key: string) => void }) {
  const t = useT();
  const open = payable(plans);
  if (!open.length) return <><Notice tone="warning">{t('This EV costs more than your safe limit. Choose a cheaper EV, or pay more at the start.')}</Notice><HiddenTerms hidden={hidden} /></>;
  const picked = open.find((p) => planKey(p) === value) ?? open[0];
  const starts = [...new Set(open.map((p) => p.cash_down))];
  const terms = open.filter((p) => p.cash_down === picked.cash_down);
  return (
    <div className="flex flex-col gap-4">
      <PlanHero plan={picked} best={picked === terms[0]} />
      {starts.length > 1 && (
        <div className="flex flex-col gap-2">
          <p id="start-money" className="type-body-medium">{t('Money you pay at the start')}</p>
          <ChipGroup aria-labelledby="start-money" value={String(picked.cash_down)} onValueChange={(start) => onChange(planKey(open.find((p) => String(p.cash_down) === start)!))}>
            {starts.map((n) => <ChipOption key={n} value={String(n)}>{money(n)}</ChipOption>)}
          </ChipGroup>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <h2 id="terms" className="type-h2">{t('Plans you can pay')}</h2>
        <OptionGroup aria-labelledby="terms" value={planKey(picked)} onValueChange={onChange}>
          {terms.map((p) => <OptionCard key={planKey(p)} value={planKey(p)} title={t('{n} months', { n: p.months })} detail={t('{amount} a month, interest {fee} in total', { amount: money(p.monthly, true), fee: money(p.total_fee, true) })} />)}
        </OptionGroup>
        <HiddenTerms hidden={hidden} />
      </div>
      <Card>
        <SummaryList>
          <SummaryRow label={t('Price')} value={money(picked.price)} />
          {picked.tradein_value > 0 && <SummaryRow label={t('Your old vehicle')} value={`−${money(picked.tradein_value)}`} />}
          {picked.vehicle_loan > 0 && <SummaryRow label={t('Loan on your old vehicle, paid off')} value={`+${money(picked.vehicle_loan)}`} />}
          {picked.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={`−${money(picked.cash_down)}`} />}
          <SummaryRow total label={t('You borrow')} value={money(picked.balance)} />
        </SummaryList>
      </Card>
      {picked.needs_approval && <Notice>{t('A finance partner has to approve this plan.')}</Notice>}
    </div>
  );
}
