// Before the trade-in is sent: the old vehicle, the EV, the plan and the visit. Four steps, as in the design.
import { useEffect, useRef, useState } from 'react';
import { Banknote, Bike, Car, CircleHelp, Coins, Gift, KeyRound, ReceiptText } from '@/assets/icons';
import { REFERRAL_COINS, TRIAL_DAYS, WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { api, dateTime, dayToday, money, type DriverView } from '@/api';
import { art } from '@/assets';
import { CheckList } from '@/components/common/CheckList';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/app/providers/Language';
import { ConfirmDialog } from '@/components/ui/alert';
import { Notice } from '@/components/ui/notice';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { StepIndicator } from '@/components/ui/step-indicator';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/LoadState';
import { EvMatchCard, FuelCompare, OtherEvCard } from '@/features/marketplace/EvMatch';
import { LoanSchedule } from '@/features/loan/LoanViews';
import { HowChosen } from '@/features/plans/HowChosen';
import { payable, PlanPicker } from '@/features/plans/PlanPicker';
import { TradeInCard } from '@/features/trade-in/TradeInCard';
import { BringList, DealerChecks, PlaceCard, TimeSlots } from '@/features/visits/VisitPicker';
import { useLive } from '@/hooks/useLive';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

const WHY = {
  no_product: 'No repayment plan covers this vehicle type right now. Choose another EV or try again later.',
  earnings: 'Repayment plans need earnings of at least {earn} a month.',
  months_driving: 'Repayment plans need at least {n} months of driving. You have {have}.',
  amount: 'No repayment plan is made for the amount you would borrow. Choose another EV.',
};

export function VehiclePage({ v, go, close, error }: DriverPageProps) {
  const t = useT();
  const { driver, usage } = v;
  const value = v.evs.flatMap((ev) => (ev.plan ? [ev.plan.tradein_value] : []))[0];
  const loans = driver.vehicle_loan + driver.other_debt_day > 0;
  return (
    <DriverPage close={close} go={go} error={error} actions={<Button onClick={() => go('finding')}>{t('Yes, find my EV')}</Button>}>
      <StepIndicator step={1} title={t('Your old vehicle')} />
      <div><h1 className="type-h1">{t(driver.trade_in ? 'Trade in this vehicle?' : 'Get your EV')}</h1><p className="text-text-2">{t('You see your repayment plan before you send anything.')}</p></div>
      <TradeInCard vehicle={{
        type: driver.type, name: driver.old_vehicle, year: driver.old_year, km_day: usage?.km_day ?? null,
        fuel_month: v.evs[0]?.savings.fuel_month ?? null, estimate: driver.trade_in && value ? { from: value, to: value } : null,
      }} />
      <LinkList>
        <LinkRow icon={Coins} title={t('My loans and vehicle')} detail={t(!driver.trade_in ? 'You keep this vehicle' : loans ? 'You told us about a loan' : 'Only if you owe money or keep this vehicle')} onClick={() => go('details')} />
        <LinkRow icon={Gift} title={t('Invite a driver')} detail={t('You both get coins')} value={REFERRAL_COINS.toLocaleString('en-US')} onClick={() => go('invite')} />
        <LinkRow icon={CircleHelp} title={t('EV guide')} detail={t('Battery swap, range, rain and safety')} onClick={() => go('help')} />
      </LinkList>
    </DriverPage>
  );
}

/** The best EV of the driver's own type: in stock, within the limit, and with enough range for the day. */
export const bestEv = (v: DriverView) => {
  const own = v.evs.filter((e) => e.type === v.driver.type);
  return own.find((e) => e.plans.length && e.covers_day !== false) ?? own.find((e) => e.plans.length) ?? own[0] ?? null;
};

/** A short look at what EV360 compares. The answer is already here, so the page moves on by itself. */
export function FindingPage({ v, go, back, error }: DriverPageProps) {
  const t = useT();
  const next = useRef(go);
  useEffect(() => { next.current = go; });
  useEffect(() => { const timer = setTimeout(() => next.current('ev', undefined, true), 1400); return () => clearTimeout(timer); }, []);
  return (
    <DriverPage title={t('Your EV')} back={back} error={error}>
      <div role="status" className="flex flex-col gap-4">
        <h2 className="type-h1">{t('Checking {n} electric vehicles', { n: v.evs.filter((e) => e.type === v.driver.type).length })}</h2>
        <CheckList items={[t('Your vehicle type first'), ...(v.usage ? [t('Range for {km} km a day', { km: v.usage.km_day })] : []), t('Payment under {amount} a month', { amount: money(v.cap * WORK_DAYS_PER_MONTH, true) }), t('Dealer stock today')].map((text) => ({ text }))} />
      </div>
      <Skeleton /><Skeleton />
    </DriverPage>
  );
}

export function EvPage({ v, ev, go, back, error }: DriverPageProps) {
  const t = useT();
  const trials = useLive(api.trials, 0);
  if (!ev) return <DriverPage title={t('Your EV')} back={back} error={error}><Notice tone="warning">{t('No EV of your type is in stock right now.')}</Notice><Button block variant="ghost" onClick={() => go('types')}>{t('I want another vehicle type')}</Button></DriverPage>;
  const others = v.evs.filter((e) => e.type === ev.type && e.id !== ev.id);
  const can = ev.plans.length > 0;
  return (
    <DriverPage title={t('Your EV')} back={back} error={error} actions={<Button disabled={!can} onClick={() => go('plan', { ev: ev.id })}>{t('See my repayment plan')}</Button>}>
      <StepIndicator step={2} title={t('Your EV')} />
      {can && ev.id === bestEv(v)?.id && <h2 className="type-h1">{t('Best for you: {ev}', { ev: ev.model })}</h2>}
      <EvMatchCard ev={ev} />
      {ev.reason && <Notice tone="warning">{t(WHY[ev.reason], { earn: money(ev.need ?? 0), n: ev.need ?? 0, have: v.driver.months_driving })}</Notice>}
      <FuelCompare savings={ev.savings} energy={ev.energy} monthly={(payable(ev.plans)[0] ?? undefined)?.monthly} />
      {trials.data?.units.some((unit) => unit.evId === ev.id) && <LinkList><LinkRow icon={KeyRound} title={t('Try it free for {n} days', { n: TRIAL_DAYS })} detail={t('Before you decide')} onClick={() => go('trial', { ev: ev.id })} /></LinkList>}
      {others.length > 0 && <h2 className="type-h2">{t('Other electric vehicles')}</h2>}
      {others.map((e) => <OtherEvCard key={e.id} ev={e} onOpen={() => { go('ev', { ev: e.id }); window.scrollTo(0, 0); }} />)}
      <Button block variant="ghost" onClick={() => go('types')}>{t('I want another vehicle type')}</Button>
    </DriverPage>
  );
}

/** Only types the driver can pay for, one EV each. */
export function TypesPage({ v, go, back, error }: DriverPageProps) {
  const t = useT();
  const first = (['2W', '3W', '4W'] as const).filter((type) => type !== v.driver.type)
    .flatMap((type) => v.evs.find((ev) => ev.type === type && ev.plans.length > 0) ?? []);
  const far = farTypes(v);
  return (
    <DriverPage title={t('Other vehicle types')} back={back} error={error}>
      <h2 className="type-h1">{t('Change to another type?')}</h2>
      <Notice tone="warning">{t('A different vehicle type may need another driving licence and another service type in your driver app. Check this first.')}</Notice>
      {first.length ? <h3 className="type-h2">{t('You can pay for these')}</h3> : <Notice>{t('No other type fits your safe limit today.')}</Notice>}
      {first.map((ev) => <OtherEvCard key={ev.id} ev={ev} onOpen={() => go('ev', { ev: ev.id })} />)}
      {far.length > 0 && <LinkList>{far.map((ev) => <LinkRow key={ev.id} icon={ev.type === '4W' ? Car : Bike} title={t(NO_FIT[ev.type])} detail={t('See what could change this')} onClick={() => go('nofit', { ev: ev.id })} />)}</LinkList>}
      <Button block variant="secondary" onClick={back}>{t('Back to my EV')}</Button>
    </DriverPage>
  );
}

/** The cheapest EV of each other type without a plan the driver can pay. */
const farTypes = (v: DriverView) => (['2W', '3W', '4W'] as const)
  .filter((type) => type !== v.driver.type && !v.evs.some((ev) => ev.type === type && ev.plans.length > 0))
  .flatMap((type) => v.evs.filter((ev) => ev.type === type).sort((a, b) => a.price - b.price)[0] ?? []);

const NO_FIT = { '2W': 'No electric motorbike fits today', '3W': 'No electric tuk-tuk fits today', '4W': 'No electric car fits today' } as const;

/** Why a vehicle type is not in the list, and what would change that. No plan above the limit is offered here. */
export function NoFitPage(props: DriverPageProps) {
  const { v, go, back, error } = props;
  const t = useT();
  // The address can name an EV that fits. Then this page looks for the first type that does not.
  const ev = props.ev && !props.ev.plans.length ? props.ev : farTypes(v)[0];
  if (!ev) return <TypesPage {...props} />;
  const longest = [...ev.hidden].sort((a, b) => b.months - a.months)[0];
  const mine = bestEv(v);
  return (
    <DriverPage title={t('Other vehicle types')} back={back} error={error} actions={<Button onClick={() => go('ev', mine ? { ev: mine.id } : undefined)}>{t('Back to my EV')}</Button>}>
      <img src={art.ev[ev.type]} alt="" className="aspect-video w-full rounded-card bg-mint object-cover" />
      <h2 className="type-h1">{t(NO_FIT[ev.type])}</h2>
      <Card><SummaryList>
        <SummaryRow label={t('Lowest price')} value={`${ev.model}, ${money(ev.price)}`} />
        {longest && <SummaryRow label={t('Longest plan')} value={`${money(longest.monthly, true)} × ${longest.months}`} />}
        <SummaryRow total label={t('Your safe limit')} value={t('{amount} a month', { amount: money((longest?.limit ?? v.cap * WORK_DAYS_PER_MONTH), true) })} />
      </SummaryList></Card>
      {ev.reason && ev.reason !== 'no_product' && <Notice tone="warning">{t(WHY[ev.reason], { earn: money(ev.need ?? 0), n: ev.need ?? 0, have: v.driver.months_driving })}</Notice>}
      <h3 className="type-h2">{t('What could change this')}</h3>
      <LinkList>
        <LinkRow icon={Banknote} title={t('A higher value for your old vehicle')} detail={t('The dealer checks it and confirms the value')} />
        {mine && mine.plans.length > 0 && <LinkRow icon={mine.type === '4W' ? Car : Bike} title={t('Another vehicle type')} detail={t('{ev} fits you today', { ev: mine.model })} onClick={() => go('ev', { ev: mine.id })} />}
      </LinkList>
      <p className="text-text-2">{t('We do not show a plan above your limit.')}</p>
    </DriverPage>
  );
}

export function PlanPage({ ev, plan, go, back, error }: DriverPageProps) {
  const t = useT();
  return (
    <DriverPage title={t('Your repayment plan')} back={back} error={error} actions={<Button disabled={!plan} onClick={() => go('visit')}>{t('Choose this plan')}</Button>}>
      <StepIndicator step={3} title={t('Your plan')} />
      <PlanPicker plans={ev?.plans ?? []} hidden={ev?.hidden} value={plan && [plan.product_id, plan.months, plan.cash_down].join(':')} onChange={(key) => go('plan', { plan: key })} />
      {plan && (
        <>
          <LinkList>
            <LinkRow icon={ReceiptText} title={t('Principal and interest')} detail={t('See every month')} onClick={() => go('table')} />
            <LinkRow icon={CircleHelp} title={t('How we chose this plan')} detail={t('Your numbers and the rules')} onClick={() => go('chosen')} />
          </LinkList>
          <p className="type-caption text-text-2">{t('Interest is {n}% a month on what is left. If the dealer changes the value, you see the new plan first.', { n: plan.fee_pct / 12 })}</p>
        </>
      )}
    </DriverPage>
  );
}

export function TablePage({ plan, back, error }: DriverPageProps) {
  const t = useT();
  return <DriverPage title={t('Principal and interest')} back={back} error={error}>{plan && <LoanSchedule loan={{ balance: plan.balance, monthly: plan.monthly, months: plan.months, fee_pct: plan.fee_pct }} start={dayToday()} paid={0} />}</DriverPage>;
}

export function ChosenPage({ v, ev, plan, back, error }: DriverPageProps) {
  const t = useT();
  if (!ev || !plan) return <DriverPage title={t('How we chose this plan')} back={back} error={error}>{null}</DriverPage>;
  const month = (perDay: number) => money(perDay * WORK_DAYS_PER_MONTH, true);
  const loans = v.driver.debt_day + v.driver.other_debt_day;
  return (
    <DriverPage title={t('How we chose this plan')} back={back} error={error} actions={<Button onClick={back}>{t('Back to my plan')}</Button>}>
      <HowChosen limit={month(plan.cap)} share={plan.share_pct}
        inputs={[
          { label: t('Earnings a month'), value: month(v.driver.earn_day), from: 'grab' },
          { label: t('Months of driving'), value: v.driver.months_driving, from: 'grab' },
          ...(loans > 0 ? [{ label: t('Loans you already pay, a month'), value: month(loans), from: v.driver.other_debt_day ? 'you' as const : 'grab' as const }] : []),
          { label: t('Petrol and service a month'), value: money(ev.savings.fuel_month), from: v.usage ? 'calculated' : 'estimate' },
          ...(plan.tradein_value > 0 ? [{ label: t('Your old vehicle'), value: money(plan.tradein_value), from: 'estimate' as const }] : []),
          { label: t('Money at the start'), value: money(plan.cash_down), from: 'choice' },
        ]}
        rules={[
          { text: t('All your loans together stay within {n}% of your earnings', { n: plan.share_pct }) },
          { text: t('You earn enough and drive long enough for this plan') },
          ...(plan.min_down_pct > 0 ? [{ text: t('The dealer takes this money at the start: {n}% or your old vehicle', { n: plan.min_down_pct }) }] : []),
        ]} />
    </DriverPage>
  );
}

/** The dealers that sell this EV with this plan, and the times they opened. */
export function VisitPage({ v, ev, plan, act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const places = useLive((signal) => api.places({ kind: 'check', evId: ev!.id, productId: plan!.product_id! }, signal), 20_000, `${ev?.id}:${plan?.product_id}`);
  const [dealerId, setDealer] = useState('');
  const [timeId, setTime] = useState('');
  const [asking, setAsking] = useState(false);
  const list = places.data?.filter((p) => p.times.length) ?? [];
  const place = list.find((p) => p.id === dealerId) ?? list[0];
  const time = place?.times.find((x) => x.id === timeId) ?? place?.times[0];
  // Someone else may have taken the time while the question was open.
  useEffect(() => { if (error) { setAsking(false); void places.refresh(); } }, [error, places.refresh]);
  return (
    <DriverPage title={t('Your dealer visit')} back={back} error={error} actions={<Button disabled={!time} onClick={() => setAsking(true)}>{t(v.driver.trade_in ? 'Send my trade-in' : 'Send my request')}</Button>}>
      <StepIndicator step={4} title={t('Your dealer visit')} />
      <div><h2 className="type-h1">{t('When can you come?')}</h2><p className="text-text-2">{t('These times are open at the dealer. The check takes 30 minutes.')}</p></div>
      {!places.data ? <LoadState error={places.error} retry={places.refresh} /> : (
        <>
          {list.length > 1 && (
            <OptionGroup aria-label={t('EV dealer')} value={place.id} onValueChange={(id) => { setDealer(id); setTime(''); }}>
              {list.map((p) => <OptionCard key={p.id} value={p.id} title={p.name} detail={p.address} />)}
            </OptionGroup>
          )}
          <TimeSlots slots={place?.times.slice(0, 5) ?? []} value={time?.id ?? ''} onChange={setTime} label={t('When can you come?')} />
          {list.length === 1 && <PlaceCard name={place.name} address={place.address} />}
        </>
      )}
      {v.driver.trade_in ? <><BringList kind="check" /><DealerChecks /><p className="text-text-2">{t('Clean your vehicle and take your things out before you go.')}</p></> : <BringList kind="trial" />}
      {ev && plan && time && (
        <ConfirmDialog open={asking} onOpenChange={setAsking} title={t(v.driver.trade_in ? 'Send your trade-in?' : 'Send your request?')} busy={busy}
          text={t('We share your vehicle with the dealer. We do not share your earnings. The dealer gets your name only after you accept the offer. You do not pay anything now.')}
          confirm={t('Agree and send')} onConfirm={() => void act(() => api.sendTradeIn({ evId: ev.id, productId: plan.product_id!, months: plan.months, timeId: time.id }), 'sent')}>
          <SummaryList>
            {v.driver.trade_in && <SummaryRow label={t('Trade in')} value={v.driver.old_vehicle} />}
            <SummaryRow label={t('You get')} value={ev.model} />
            {plan.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={money(plan.cash_down)} />}
            <SummaryRow label={t('Plan')} value={`${money(plan.monthly, true)} × ${plan.months}`} />
            <SummaryRow label={t('Dealer')} value={place.name} />
            <SummaryRow label={t('Time')} value={dateTime(time.at)} />
          </SummaryList>
        </ConfirmDialog>
      )}
    </DriverPage>
  );
}

