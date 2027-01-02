import type { DriverOffer, Plan } from '@ev360/contracts';
import { money } from '@ev360/shared';
import { Detail, Label } from '@/components/ui';
import { useLocale } from '@/locales/locale';

export function PlanSummary({ plan }: { plan: Plan | DriverOffer }) {
  const { t } = useLocale();
  return <>
    <Label tone="title">{money(plan.monthly, true) + t('/month')}</Label>
    <Detail label={t('Months')} value={plan.months} />
    <Detail label={t('Price')} value={money(plan.price, true)} />
    <Detail label={t('Trade-in value')} value={money(plan.tradein_value, true)} />
    <Detail label={t('Cash at the start')} value={money(plan.cash_down, true)} />
    <Detail label={t('Total interest')} value={money(plan.total_fee, true)} />
    <Detail label={t('Daily payment')} value={money(plan.daily, true)} />
    <Detail label={t('Daily payment limit')} value={money(plan.cap, true)} />
    {plan.needs_approval && <Label>{t('Requires finance approval.')}</Label>}
  </>;
}
