// Plans that fit what the driver asked for. They come from the plans the API sent, so none is above the safe limit.
import type { PlanWish } from '@ev360/contracts';
import { findPlans, sayFound } from '@ev360/shared/assistant';
import { money, type DriverView } from '@/api';
import { useLang, useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { ChatBubble } from '@/components/ui/chat-bubble';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { planKey } from '@/features/plans/PlanPicker';

export function FoundPlans({ v, wish, go }: { v: DriverView; wish: PlanWish; go: (page: string, picks?: { ev?: string; plan?: string }) => void }) {
  const t = useT();
  const { lang } = useLang();
  const found = findPlans(wish, v.evs.map((e) => ({ ...e, options: e.plans })), v.driver.type, v.usage?.km_days ?? null);
  return (
    <>
      <ChatBubble from="assistant">{sayFound(wish, found, v.cap)[lang]}</ChatBubble>
      {found.plans.map((p) => {
        const plan = v.evs.find((e) => e.id === p.ev_id)!.plans.find((x) => x.product_id === p.product_id && x.months === p.months && x.cash_down === p.cash_down)!;
        return (
          <Card key={p.ev_id} data-slot="found-plan">
            <CardTitle>{p.model}</CardTitle>
            <SummaryList>
              <SummaryRow total label={t('{n} months', { n: p.months })} value={t('{amount} a month', { amount: money(p.monthly, true) })} />
              <SummaryRow label={t('Money at the start')} value={money(p.cash_down)} />
            </SummaryList>
            <p className="type-body text-text-2">{p.days ? t('{km} km on one charge. Enough on {ok} of your {of} working days.', { km: p.range_km, ok: p.days.ok, of: p.days.of }) : t('{km} km on one battery', { km: p.range_km })}</p>
            <Button block variant="secondary" onClick={() => go('plan', { ev: p.ev_id, plan: planKey(plan) })}>{t('See this plan')}</Button>
          </Card>
        );
      })}
    </>
  );
}
