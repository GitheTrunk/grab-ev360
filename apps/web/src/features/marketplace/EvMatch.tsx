import { ChevronRight } from '@/assets/icons';
import type { EvChoice, VType } from '@ev360/contracts';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { CheckList, type Check } from '@/components/common/CheckList';
import { payable } from '@/features/plans/PlanPicker';
import { VehicleLine } from '@/components/common/VehicleLine';
import { StatusBadge } from '@/components/ui/status-badge';
import { Card, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';

/** The four things we compare, in the same order for every EV: range, payment, saving and stock. */
function useMatch(ev: EvChoice): Check[] {
  const t = useT();
  // The same plan that the next page opens with.
  const plan = payable(ev.plans)[0] ?? ev.plan;
  const save = ev.energy.petrol_month - ev.energy.electricity_month;
  return [
    { ok: ev.covers_day !== false, text: ev.covers_day === false ? t('You need to charge or swap during the day') : t('{km} km on one battery', { km: ev.range_km }) },
    plan?.fits
      ? { ok: true, text: t('{amount} a month for {n} months', { amount: money(plan.monthly, true), n: plan.months }) }
      : { ok: false, text: t('No plan under your safe limit') },
    { ok: save > 0, text: save > 0 ? t('Saves about {amount} a month on fuel', { amount: money(save, true) }) : t('No fuel saving') },
    { ok: ev.stock > 0, text: ev.stock > 0 ? t('{n} in stock', { n: ev.stock }) : t('Not in stock now') },
  ];
}

/** The EV we suggest first, with the reasons. */
export function EvMatchCard({ ev }: { ev: EvChoice }) {
  const t = useT();
  const checks = useMatch(ev);
  return (
    <Card tone="picked">
      <img src={art.ev[ev.type]} alt="" className="aspect-video w-full rounded-field bg-mint object-cover" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-h2">{ev.model}</h2>
        <StatusBadge tone="success">{t('{n} of {total} checks', { n: checks.filter((c) => c.ok).length, total: checks.length })}</StatusBadge>
      </div>
      <p className="text-text-2">{money(ev.price)}</p>
      <CheckList items={checks} />
      <p className="type-caption text-text-2">{t('The picture shows the type of vehicle.')}</p>
    </Card>
  );
}

/** Another EV of the same type. It names only what is less good, so the driver sees the difference fast. */
export function OtherEvCard({ ev, onOpen }: { ev: EvChoice; onOpen: () => void }) {
  const t = useT();
  const checks = useMatch(ev);
  const weak = checks.filter((c) => !c.ok);
  return (
    <button type="button" onClick={onOpen} className="w-full rounded-card border bg-white p-4 text-left hover:bg-bg">
      <VehicleLine type={ev.type} name={ev.model} detail={money(ev.price)} aside={<><StatusBadge>{t('{n} of {total}', { n: checks.length - weak.length, total: checks.length })}</StatusBadge><ChevronRight aria-hidden className="size-5 text-text-2" /></>} />
      {weak.length > 0 && <CheckList items={weak} className="mt-3" />}
    </button>
  );
}

/** What the driver pays for energy now and with the EV. The bars share one scale. Service and the loan are not in the bars. */
export function FuelCompare({ savings, energy, monthly }: Pick<EvChoice, 'savings' | 'energy'> & { /** The loan payment a month, when there is a plan. */ monthly?: number }) {
  const t = useT();
  const { petrol_month: petrol, electricity_month: electric } = energy;
  const save = petrol - electric;
  const service = savings.save_month - save;
  const most = Math.max(petrol, electric, 1);
  const bars = [
    { label: t('Petrol now'), value: petrol, tone: 'petrol' },
    { label: t('Electricity'), value: electric, tone: 'electric' },
  ] as const;
  return (
    <Card>
      <CardTitle>{t('Petrol or EV, each month')}</CardTitle>
      {bars.map((bar) => (
        <div key={bar.label} className="flex flex-col gap-2">
          <div className="flex justify-between gap-3"><span>{bar.label}</span><b className="type-body-strong tabular-nums">{money(bar.value, true)}</b></div>
          <Progress aria-hidden value={(bar.value / most) * 100} tone={bar.tone} className="h-4 rounded-l-none rounded-r-sm bg-transparent [&>*]:rounded-none" />
        </div>
      ))}
      {save > 0 && <p className="type-body-strong text-forest">{t('You save about {amount} a month on energy. That is {year} a year.', { amount: money(save, true), year: money(save * 12) })}</p>}
      <SummaryList>
        {service > 0.5 && <SummaryRow label={t('Service costs less, about')} value={t('{amount} a month', { amount: money(service) })} />}
        {monthly !== undefined && <SummaryRow label={t('Your EV payment, not in the bars')} value={t('{amount} a month', { amount: money(monthly, true) })} />}
      </SummaryList>
      <p className="type-caption text-text-2">{t('An estimate: your days and distance, 26 working days a month and the energy prices that staff set.')}</p>
    </Card>
  );
}

/** For a change of vehicle type. Only types with a plan the driver can pay belong here. */
export function OtherTypeCard({ type, model, price, line }: { type: VType; model: string; price: number; line: string }) {
  return <Card><VehicleLine type={type} name={model} detail={money(price)} /><CheckList items={[{ text: line }]} /></Card>;
}
