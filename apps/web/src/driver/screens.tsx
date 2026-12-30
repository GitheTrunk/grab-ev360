import { useState, type ReactNode } from 'react';
import { type DriverOffer, type EvChoice, api, dateTime, day, money, type DeclineReason, type DriverView } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Meter, Row, Tag, VehiclePhoto } from '../ui';
import { StopWithDealer, VisitNotes } from './VehicleCheck';
import { TrialStatus, TryIt } from './Trial';

export interface ScreenProps {
  v: DriverView;
  busy: boolean;
  page: number;
  setPage: (n: number) => void;
  ev: EvChoice | null;
  pickEv: (id: string) => void;
  productId: string | null;
  pickProduct: (id: string) => void;
  go: (step: 'savings' | 'offers' | 'check' | 'handover') => void;
  act: (fn: () => Promise<DriverView>) => Promise<void>;
}

/** The page body, with the main buttons held at the bottom as in the design. */
export function Screen({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const t = useT();
  return (
    <>
      <div className="flex-1 space-y-4 px-5 pt-3 pb-6">{children}
        <p className="pt-2 text-center text-[11px] text-mut">{t('Team concept for Grab × DICHI Techpreneur 2.0. Not an official Grab product.')}</p>
      </div>
      {actions && <div className="sticky bottom-0 space-y-2 border-t border-line bg-white px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{actions}</div>}
    </>
  );
}

export const Title = ({ children }: { children: ReactNode }) => <h1 className="text-2xl leading-8 font-bold tracking-tight">{children}</h1>;

function Steps({ n, label }: { n: number; label: string }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <div className="flex gap-2 text-sm"><b className="shrink-0 font-semibold text-brand-dark">{t('Step {n} of {total}', { n, total: 3 })}</b><span className="text-mut">{label}</span></div>
      <div className="flex gap-1">{[1, 2, 3].map((i) => <div key={i} className={cx('h-1 flex-1 rounded-full', i <= n ? 'bg-brand' : 'bg-line')} />)}</div>
    </div>
  );
}

/** A value the driver app already knows. It has no border, because it cannot be changed here. */
function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{label}</div>
      <div className="flex h-12 items-center rounded-xl bg-paper px-3 text-base font-semibold">{value}</div>
    </div>
  );
}

function Saving({ ev, measured }: { ev: EvChoice; measured: boolean }) {
  const t = useT();
  const s = ev.savings;
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-paper p-3">
          <div className="text-sm text-mut">{t('Petrol')}</div>
          <div className="text-xl font-bold">{money(s.fuel_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
        </div>
        <div className="rounded-xl bg-brand-light p-3">
          <div className="text-sm text-brand-dark">{t('EV')}</div>
          <div className="text-xl font-bold">{money(s.ev_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
        </div>
      </div>
      {s.save_month > 0
        ? <div className="text-center text-2xl font-bold text-brand-dark">+{money(s.save_month)}{t('/month')} <span className="text-base">{t('saved')}</span></div>
        : <div className="text-center font-semibold text-alert">{t('This EV would cost you more each month than petrol.')}</div>}
      <Meter pct={(s.ev_month / s.fuel_month) * 100} />
      <p className="text-xs text-mut">{t(measured ? 'This is an estimate based on your recorded distance and typical fuel use.' : 'This is an estimate based on typical costs for your vehicle type.')}</p>
    </div>
  );
}

/** The plan shown first when it fits, otherwise any down payment that does. */
const fitting = (e: EvChoice) => (e.plan?.fits ? e.plan : e.options.find((x) => x.fits));

function EvCard({ e, on, pick }: { e: EvChoice; on: boolean; pick: () => void }) {
  const t = useT();
  const fits = fitting(e);
  return (
    <button aria-pressed={on} onClick={pick} className={cx('block w-full overflow-hidden rounded-2xl border text-left', on ? 'border-brand-dark ring-1 ring-brand-dark' : 'border-line')}>
      {on && <VehiclePhoto type={e.type} className="h-44 w-full rounded-none" />}
      <div className={cx('flex items-center gap-3 p-3', on && 'border-t border-line')}>
        {!on && <VehiclePhoto type={e.type} className="h-14 w-20 shrink-0" />}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-start justify-between gap-2 text-base font-semibold"><span>{e.model}</span><span>{money(e.price)}</span></div>
          <div className="flex justify-between gap-2 text-sm text-mut">
            <span>{t('about {n} km', { n: e.range_km })}</span>
            {e.savings.save_month > 0 && <span className="font-semibold text-brand-dark">+{money(e.savings.save_month)}{t('/month')}</span>}
          </div>
          {e.plan && <div className={cx('text-xs font-semibold', fits ? 'text-brand-dark' : 'text-alert')}>{fits ? t('Fits your limit: {amount} a month', { amount: money(fits.monthly) }) : t('Above your safe limit')}</div>}
          {e.covers_day === false && <div className="text-xs text-sun-dark">{t('Less range than your usual day')}</div>}
        </div>
      </div>
    </button>
  );
}

const chip = (on: boolean) => cx('min-h-11 flex-1 rounded-xl border font-semibold', on ? 'border-brand-dark bg-brand-light text-brand-dark' : 'border-line text-mut');

/** Old vehicle, loan and cash: how the price becomes what is left to pay. */
function Sum({ x, credit }: { x: Pick<DriverOffer, 'price' | 'tradein_value' | 'vehicle_loan' | 'cash_down' | 'balance'>; credit: string }) {
  const t = useT();
  return (
    <>
      {x.tradein_value > 0 && <Row label={credit} value={`−${money(x.tradein_value)}`} />}
      {x.vehicle_loan > 0 && <Row label={t('Loan on your old vehicle, paid off')} value={`+${money(x.vehicle_loan)}`} />}
      {x.cash_down > 0 && <Row label={t('Cash you pay at the start')} value={`−${money(x.cash_down)}`} />}
      <div className="border-t border-line" />
      <Row label={t('Remaining balance')} value={<span className="text-xl">{money(x.balance)}</span>} />
    </>
  );
}

/** What is still owed on the vehicle being traded in. */
function VehicleLoan({ now, busy, save }: { now: number; busy: boolean; save: (n: number) => void }) {
  const t = useT();
  const [open, setOpen] = useState(now > 0);
  const [owed, setOwed] = useState(now > 0 ? String(now) : '');
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <b className="block font-semibold">{t('Do you still owe money on this vehicle?')}</b>
      <div className="flex gap-2">
        <button className={chip(!open)} aria-pressed={!open} disabled={busy} onClick={() => { setOpen(false); setOwed(''); if (now > 0) save(0); }}>{t('No')}</button>
        <button className={chip(open)} aria-pressed={open} onClick={() => setOpen(true)}>{t('Yes')}</button>
      </div>
      {open && (
        <label className="block text-sm">{t('How much is left to pay in total? ($)')}
          <input type="number" inputMode="numeric" min={0} max={100000} value={owed} onChange={(e) => setOwed(e.target.value)}
            onBlur={() => { if (Number(owed) !== now) save(Number(owed)); }}
            className="mt-1 min-h-12 w-full rounded-xl border border-line px-3 text-base outline-none focus:border-brand focus:ring-1 focus:ring-brand" />
        </label>
      )}
      {open && <p className="text-xs text-mut">{t('Your trade-in value pays this off first. Dealers see this amount.')}</p>}
    </div>
  );
}

/** The one question the driver app cannot answer. Asked per month, as people pay loans, and kept per working day. */
function OtherLoans({ now, busy, save }: { now: number; busy: boolean; save: (perDay: number) => void }) {
  const t = useT();
  const [open, setOpen] = useState(now > 0);
  const [month, setMonth] = useState(now > 0 ? String(Math.round(now * 26)) : '');
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <b className="block font-semibold">{t('Do you repay any other loan?')}</b>
      <div className="flex gap-2">
        <button className={chip(!open)} aria-pressed={!open} disabled={busy} onClick={() => { setOpen(false); setMonth(''); if (now > 0) save(0); }}>{t('No')}</button>
        <button className={chip(open)} aria-pressed={open} onClick={() => setOpen(true)}>{t('Yes')}</button>
      </div>
      {open && (
        <label className="block text-sm">{t('How much each month? ($)')}
          <input type="number" inputMode="numeric" min={0} max={20000} value={month} onChange={(e) => setMonth(e.target.value)}
            onBlur={() => { const perDay = Math.round((Number(month) / 26) * 100) / 100; if (perDay !== now) save(perDay); }}
            className="mt-1 min-h-12 w-full rounded-xl border border-line px-3 text-base outline-none focus:border-brand focus:ring-1 focus:ring-brand" />
        </label>
      )}
      <p className="text-xs text-mut">{t('Your driver app cannot see these. They keep your plan within what you can pay.')}</p>
    </div>
  );
}

const NO_PLAN = {
  no_product: 'No repayment plan covers this vehicle type right now. Choose another EV or try again later.',
  earnings: 'Repayment plans need earnings of at least {earn} a month.',
  months_driving: 'Repayment plans need at least {n} months of driving. You have {have}.',
};

/** What an EV could save. Before asking dealers, it is three short screens: your vehicle, the EV, the plan. */
export function Savings({ v, busy, act, page, setPage, go, ev, pickEv, productId, pickProduct }: ScreenProps) {
  const t = useT();
  const [allTypes, setAllTypes] = useState(false);

  if (v.driver.stage !== 'new') {
    return (
      <Screen actions={<Button onClick={() => go('offers')}>{t('See offers')}</Button>}>
        <Title>{t('Your savings')}</Title>
        {ev && <VehiclePhoto type={ev.type} label={ev.model} />}
        {ev && <Saving ev={ev} measured={!!v.usage} />}
      </Screen>
    );
  }

  if (page === 1) {
    const tradein = v.evs.find((e) => e.plan)?.plan?.tradein_value;
    return (
      <Screen actions={<Button onClick={() => setPage(2)}>{t('Continue')}</Button>}>
        <Steps n={1} label={t('Your vehicle')} />
        <p className="text-mut">{t('Hello, {name}', { name: v.driver.name })}</p>
        <Title>{t('Check your vehicle')}</Title>
        <p className="text-sm text-mut">{t('Your driver app filled this in. If something is wrong, change it there first.')}</p>
        <VehiclePhoto type={v.driver.type} ev={false} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Your vehicle')} value={v.driver.old_vehicle} />
          <Field label={t('Year')} value={v.driver.old_year} />
        </div>
        <div className="space-y-3 rounded-2xl border border-line p-4">
          <b className="block font-semibold">{t('Do you want to trade in this vehicle?')}</b>
          <div className="flex gap-2">
            {[true, false].map((x) => <button key={String(x)} className={chip(v.driver.trade_in === x)} aria-pressed={v.driver.trade_in === x} disabled={busy} onClick={() => v.driver.trade_in !== x && act(() => api.setDetails({ tradeIn: x }))}>{t(x ? 'Yes' : 'No, I keep it')}</button>)}
          </div>
          {v.driver.trade_in && tradein !== undefined && <Row label={t('Estimated trade-in value')} value={money(tradein)} />}
          {v.driver.trade_in && <p className="text-xs text-mut">{t('The dealer confirms the final trade-in value after checking your vehicle.')}</p>}
          {v.driver.trade_in && <VehicleLoan now={v.driver.vehicle_loan} busy={busy} save={(vehicleLoan) => act(() => api.setDetails({ vehicleLoan }))} />}
        </div>
        {v.usage && (
          <div className="rounded-2xl border border-line p-4">
            <b className="font-semibold">{t('Your last {n} working days', { n: v.usage.days })}</b>
            <Row label={t('Trips a day')} value={v.usage.trips_day} />
            <Row label={t('Distance a day')} value={t('about {n} km', { n: v.usage.km_day })} />
            <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
            {v.driver.debt_day > 0 && <Row label={t('Loan repayments taken from earnings')} value={`${money(v.driver.debt_day, true)}${t('/day')}`} />}
            <p className="text-xs text-mut">{t('Test data for this demo, not real driver records.')}</p>
          </div>
        )}
        <OtherLoans now={v.driver.other_debt_day} busy={busy} save={(perDay) => act(() => api.setDetails({ perDay }))} />
      </Screen>
    );
  }

  if (page === 2) {
    const shown = v.evs.filter((e) => allTypes || e.type === v.driver.type || e.id === ev?.id);
    return (
      <Screen actions={<Button disabled={!ev} onClick={() => setPage(3)}>{t('Continue')}</Button>}>
        <Steps n={2} label={t('Choose your EV')} />
        <Title>{t('Choose your EV')}</Title>
        <TrialStatus v={v} busy={busy} act={act} />
        {allTypes && <p className="rounded-xl bg-sun-light p-3 text-sm text-sun-dark">{t('A different vehicle type may need another driving licence and another service type in your driver app. Check this first.')}</p>}
        {shown.length === 0 && <Card className="text-mut">{t('No EV of your type is in stock right now.')}</Card>}
        {shown.map((e) => <EvCard key={e.id} e={e} on={e.id === ev?.id} pick={() => pickEv(e.id)} />)}
        {!allTypes && <Button variant="ghost" onClick={() => setAllTypes(true)}>{t('I want to change vehicle type')}</Button>}
        {ev && <TryIt key={ev.id} v={v} ev={ev} busy={busy} act={act} />}
        {ev && <Saving ev={ev} measured={!!v.usage} />}
      </Screen>
    );
  }

  // The options are separate copies of the plan, so they are compared by what they mean to the driver.
  const plan = ev?.options.find((x) => x.product_id === productId) ?? ev?.options.find((x) => x.product_id === ev.plan?.product_id) ?? ev?.plan;
  const other = plan && !plan.fits ? v.evs.find((e) => e.id !== ev?.id && e.type === v.driver.type && e.covers_day !== false && fitting(e)) : undefined;
  const why = NO_PLAN[ev?.reason ?? 'no_product'];
  return (
    <Screen actions={<Button disabled={busy || !plan} onClick={() => ev && plan && act(() => api.requestOffers(ev.id, plan.product_id ?? undefined))}>{busy ? t('Sending…') : t(plan && !plan.fits ? 'Ask dealers for a better price' : 'Send to dealers')}</Button>}>
      <Steps n={3} label={t('Your repayment plan')} />
      <Title>{t('Your repayment plan')}</Title>
      {ev && !plan && (
        <p className="rounded-xl bg-[#fde8e2] p-4 text-alert">{t(why, { earn: money(ev.need ?? 0), n: ev.need ?? 0, have: v.driver.months_driving })}</p>
      )}
      {ev && plan && (
        <>
          {(ev.options.length > 1 || (ev.locked.length > 0 && plan.cash_down > 0)) && (
            <div className="space-y-2">
              <b className="block font-semibold">{t('How much can you pay at the start?')}</b>
              <div className="flex gap-2">
                {ev.options.map((x) => (
                  <button key={x.product_id} className={cx(chip(x.product_id === plan.product_id), 'px-1 py-2')} aria-pressed={x.product_id === plan.product_id} onClick={() => pickProduct(x.product_id!)}>
                    <span className="block text-lg leading-6 font-bold">{money(x.cash_down)}</span>
                    <span className="block text-xs font-medium">{t('{n}% down', { n: x.min_down_pct })}</span>
                  </button>
                ))}
              </div>
              {ev.locked.map((x) => <p key={x.min_down_pct} className="text-xs text-mut">{t('{n}% down needs earnings of {earn} a month and {months} months of driving.', { n: x.min_down_pct, earn: money(x.min_earn_month), months: x.min_months_driving })}</p>)}
            </div>
          )}
          {plan.needs_approval && <p className="rounded-xl bg-sun-light p-3 text-sm text-sun-dark">{t('This down payment needs approval from our finance partner. The dealer tells you the answer.')}</p>}
          {plan.cash_down === 0 && plan.min_down_pct > 0 && plan.tradein_value > 0 && ev.options.length === 1 && <p className="text-sm text-brand-dark">{t('Your trade-in covers the down payment, so you pay no cash at the start.')}</p>}
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <Row label={ev.model} value={money(plan.price)} />
            <Sum x={plan} credit={t('Estimated trade-in value')} />
          </div>
          <div className={cx('rounded-xl border p-4', plan.fits ? 'border-brand-dark bg-brand-light' : 'border-alert bg-[#fde8e2]')}>
            <div className="text-2xl font-bold">{money(plan.monthly, true)}{t('/month')}</div>
            <div className="text-sm">{t('{n} months', { n: plan.months })} · {money(plan.daily, true)}{t('/day')}</div>
          </div>
          <p className={cx('text-sm', plan.fits ? 'text-brand-dark' : 'text-alert')}>
            {plan.fits
              ? t('This is the shortest plan that stays under your {pct}% limit ({cap}/day).', { pct: plan.share_pct, cap: money(plan.cap, true) })
              : plan.cap <= 0
                ? t('Your current loan repayments already use your whole {pct}% limit, so no new payment fits yet. Pay down a loan first.', { pct: plan.share_pct })
                : t('Even over {n} months this is {daily} a day, above your limit of {cap}. You need a price {gap} lower, or a higher trade-in. Dealers can still send you offers.', { n: plan.months, daily: money(plan.daily, true), cap: money(plan.cap, true), gap: money(plan.short_by) })}
          </p>
          {other && (
            <div className="space-y-3 rounded-2xl border border-brand-dark p-4">
              <p><b className="font-semibold">{other.model}</b><br />{t('Fits your limit: {amount} a month', { amount: money(fitting(other)!.monthly) })}</p>
              <Button variant="ghost" onClick={() => { pickEv(other.id); pickProduct(fitting(other)!.product_id!); window.scrollTo(0, 0); }}>{t('Choose this EV instead')}</Button>
            </div>
          )}
          <div>
            <Row label={t('Interest')} value={t('{n}% a month', { n: plan.fee_pct / 12 })} />
            <Row label={t('Total interest over {n} months', { n: plan.months })} value={money(plan.total_fee)} />
            <Row label={t('Estimated fuel saving')} value={`${money(ev.savings.save_month)}${t('/month')}`} />
            {plan.monthly > ev.savings.save_month
              ? <Row label={t('You pay more than now, for {n} months', { n: plan.months })} value={`${money(plan.monthly - ev.savings.save_month, true)}${t('/month')}`} />
              : <Row label={t('You pay less than now')} value={`${money(ev.savings.save_month - plan.monthly, true)}${t('/month')}`} />}
          </div>
          <p className="rounded-xl bg-mint p-3 text-xs text-forest">{t('This is an estimate. The dealer confirms the final price, and a finance partner has to agree to the loan.')}</p>
        </>
      )}
    </Screen>
  );
}

export const DECLINED: Record<DeclineReason, string> = {
  stock: 'This EV is not available',
  condition: 'The old vehicle does not qualify for a trade-in',
  papers: 'Papers of the old vehicle are missing',
  loan: 'The repayment plan was not approved',
  other: 'Another reason',
};

export function Offers({ v, busy, act, go }: ScreenProps) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const best = v.offers[0];
  return (
    <Screen actions={v.accepted ? <Button onClick={() => go(v.needs_check ? 'check' : 'handover')}>{t('Continue')}</Button> : undefined}>
      <Title>
        {v.all_declined ? t('No dealer can help with this request') : best ? !v.driver.trade_in ? t('{dealer} sent you an offer', { dealer: (v.accepted ?? best).dealer }) : t('{dealer} offers {value} for your {vehicle}', { dealer: (v.accepted ?? best).dealer, value: money((v.accepted ?? best).tradein_value), vehicle: v.driver.old_vehicle })
          : t('Waiting for dealers. Their offers will appear here.')}
      </Title>
      {!v.accepted && <TrialStatus v={v} busy={busy} act={act} />}
      {v.declines.map((x) => (
        <div key={x.dealer} className="rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between gap-2"><b className="font-semibold">{x.dealer}</b><Tag tone="red">{t('Declined')}</Tag></div>
          <p className="mt-1">{t(DECLINED[x.reason])}</p>
          {x.note && <p className="text-sm text-mut">“{x.note}”</p>}
        </div>
      ))}
      {!best && !v.all_declined && <img src="/vehicles/hero.jpg" alt="" className="w-full rounded-2xl" />}
      {!best && !v.all_declined && v.ev && (
        <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
          <VehiclePhoto type={v.ev.type} className="h-14 w-20 shrink-0" />
          <div className="min-w-0 flex-1"><div className="text-sm text-mut">{t('You asked for')}</div><b className="font-semibold">{v.ev.model}</b></div>
          <b>{money(v.ev.price)}</b>
        </div>
      )}
      <div className="rounded-2xl border border-line p-4">
        <b className="font-semibold">{t('What you can safely pay')}</b>
        <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
        <Row label={t('Existing loan repayments')} value={`${money(v.driver.debt_day + v.driver.other_debt_day, true)}${t('/day')}`} />
        <Row label={t('Safe limit for a new payment ({pct}%)', { pct: v.share_pct })} value={`${money(v.cap, true)}${t('/day')}`} />
      </div>
      {v.driver.stage === 'requested' && best && <VisitNotes v={v} />}
      {v.offers.map((o, i) => (
        <div key={o.id} className={cx('space-y-2 rounded-2xl border p-4', o.status === 'accepted' ? 'border-brand-dark bg-brand-light' : 'border-line', o.status === 'declined' && 'opacity-50')}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="text-base font-semibold">{o.dealer}</b>
              <div className="text-sm text-mut">{o.ev_model} · {t('{n} months', { n: o.months })}</div>
            </div>
            {o.status === 'accepted' ? <Tag>{t('Accepted')}</Tag> : !v.accepted && v.offers.length > 1 && i === 0 && o.affordable ? <Tag tone="sun">{t('Lowest payment')}</Tag> : null}
          </div>
          <Row label={t('Price')} value={money(o.price)} />
          <Sum x={o} credit={t('Your {vehicle} trade-in', { vehicle: v.driver.old_vehicle })} />
          <div className={cx('rounded-xl px-3 py-2', o.affordable ? 'bg-mint' : 'bg-[#fde8e2]')}>
            <div className="text-xl font-bold">{money(o.monthly, true)}{t('/month')} <span className="text-sm font-medium text-mut">{money(o.daily, true)}{t('/day')}</span></div>
            <div className={cx('text-sm', o.affordable ? 'text-brand-dark' : 'text-alert')}>
              {t(o.affordable ? 'Within your {pct}% safe limit ({cap}/day)' : 'Above your {pct}% safe limit ({cap}/day)', { pct: o.share_pct, cap: money(o.cap, true) })}
            </div>
            <div className="text-xs text-mut">{t('Paid monthly, with {n}% interest a month. The amount a day counts 26 working days.', { n: o.fee_pct / 12 })}</div>
          </div>
          {!v.accepted && !o.affordable && (
            <p className="text-sm text-alert">
              {o.months_needed === null
                ? t('No repayment term fits your limit at this price. Ask the dealer for a lower price or a higher trade-in.')
                : t('To fit your limit, ask the dealer for {n} months or more, or a lower price.', { n: o.months_needed })}
            </p>
          )}
          {!v.accepted && o.affordable && <Button disabled={busy} onClick={() => act(() => api.acceptOffer(o.id))}>{t('Accept offer')}</Button>}
        </div>
      ))}
      {v.offers.length > 0 && !v.accepted && v.driver.trade_in && <p className="text-xs text-mut">{t('This trade-in value is an estimate. After you accept, you book a day for the dealer to check your vehicle, and you agree to the final numbers.')}</p>}
      {!v.accepted && (v.all_declined
        ? <Button disabled={busy} onClick={() => act(() => api.cancelRequest())}>{t('Choose another EV')}</Button>
        : sure
          ? (
            <div className="space-y-2 rounded-2xl border border-line p-4">
              <p>{t('This takes back your request and any offers. You can then ask again.')}</p>
              <Button variant="danger" disabled={busy} onClick={() => act(() => api.cancelRequest())}>{t('Take back my request')}</Button>
              <button className="min-h-11 w-full font-semibold text-mut" onClick={() => setSure(false)}>{t('Keep waiting')}</button>
            </div>
          )
          : <button className="min-h-11 w-full font-semibold text-mut underline" onClick={() => setSure(true)}>{t('Change my EV or plan')}</button>)}
    </Screen>
  );
}

/** A moment as the date field wants it, in the phone's own time. */
export function localTime(days = 0, hour?: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  if (hour !== undefined) d.setHours(hour, 0, 0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function Handover({ v, busy, act }: ScreenProps) {
  const t = useT();
  // Tomorrow at 9:00 is a sensible start, so most drivers only have to tap Send.
  const [at, setAt] = useState(() => localTime(1, 9));
  const [change, setChange] = useState(false);
  const { handover_at, handover_ok, stage } = v.driver;
  if (!v.accepted) return null;
  return (
    <Screen>
      {(v.trial?.status === 'requested' || v.trial?.status === 'confirmed') && <TrialStatus v={v} busy={busy} act={act} />}
      {/* the handover scene shows a tuk-tuk, so other types get their own vehicle */}
      {v.accepted.type === '3W'
        ? <img src="/vehicles/handover-3w.jpg" alt="" className="aspect-video w-full rounded-xl object-cover" />
        : <VehiclePhoto type={v.accepted.type} label={v.accepted.ev_model} />}
      <Card>
        <div className="flex items-center justify-between"><b>{v.accepted.dealer}</b><Tag>{t('Offer accepted')}</Tag></div>
        <div className="text-sm text-mut">{v.accepted.ev_model} · {money(v.accepted.monthly, true)}{t('/month')}</div>
      </Card>
      {stage === 'accepted' && <VisitNotes v={v} cancelledAt={handover_at} />}
      {handover_at && stage !== 'accepted' && !change ? (
        <Card tone="soft" className="space-y-1 text-center">
          <div className="text-sm text-brand-dark">{t(handover_ok ? 'Handover confirmed by the dealer' : 'Your proposed handover time')}</div>
          <div className="text-xl font-bold">{dateTime(handover_at)}</div>
          <div className="text-sm text-mut">{!handover_ok ? t('Waiting for the dealer to confirm.') : v.driver.trade_in ? t('Bring your old vehicle and its papers.') : t('Bring your ID and driving licence.')}
            {handover_ok && v.accepted.cash_down > 0 && <div>{t('Cash to bring: {amount}', { amount: money(v.accepted.cash_down) })}</div>}</div>
          {stage === 'handover' && !handover_ok && <button className="min-h-11 px-3 text-sm font-semibold text-brand-dark underline" onClick={() => setChange(true)}>{t('Pick another time')}</button>}
        </Card>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => api.proposeHandover(new Date(at).toISOString())); setChange(false); }}>
          <label className="block text-sm font-semibold">{t('Pick a handover time')}
            <input type="datetime-local" required min={localTime()} value={at} onChange={(e) => setAt(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-base font-normal" />
          </label>
          {v.check?.agreed && <p className="text-sm text-mut">{t('It can be today, if the dealer agrees.')}</p>}
          <Button disabled={!at || busy}>{busy ? t('Sending…') : t('Send to the dealer')}</Button>
        </form>
      )}
      {v.can_leave && <StopWithDealer v={v} busy={busy} act={act} />}
    </Screen>
  );
}

/** After the handover: the EV, what is paid, and when the next payments are due. */
export function MyEv({ v }: ScreenProps) {
  const t = useT();
  const r = v.my_ev;
  const o = v.accepted;
  if (!r || !o) return null;
  return (
    <Screen>
      <VehiclePhoto type={o.type} label={o.ev_model} />
      {r.next ? (
        <div className={cx('rounded-2xl p-5', r.next.late ? 'bg-[#fde8e2]' : 'bg-brand-light')}>
          <div className={cx('text-sm font-semibold', r.next.late ? 'text-alert' : 'text-brand-dark')}>{t(r.next.late ? 'Payment overdue' : 'Next payment')}</div>
          <div className="text-3xl font-bold tracking-tight">{money(r.next.amount, true)}</div>
          <div>{t('due {date}', { date: day(r.next.due) })}</div>
          {r.late > 1 && <div className="mt-1 text-sm text-alert">{t('{n} payments are overdue. Call your dealer.', { n: r.late })}</div>}
        </div>
      ) : (
        <div className="rounded-2xl bg-brand-light p-5 text-2xl font-bold text-brand-dark">{t('Nothing left to pay')}</div>
      )}
      {r.count > 0 && (
        <div className="space-y-2 rounded-2xl border border-line p-4">
          <Meter pct={(r.paid / r.total) * 100} />
          <Row label={t('Paid')} value={`${money(r.paid, true)} (${r.paid_count}/${r.count})`} />
          <Row label={t('Left to pay')} value={money(r.left, true)} />
        </div>
      )}
      {r.rows.length > 0 && (
        <div className="rounded-2xl border border-line p-4">
          <b className="font-semibold">{t('Payment dates')}</b>
          {r.rows.map((p) => (
            <div key={p.n} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
              <span className="w-6 text-sm text-mut tabular-nums">{p.n}</span>
              <span className="flex-1">{day(p.due)}</span>
              <span className="tabular-nums">{money(p.amount, true)}</span>
              {p.paid_at ? <Tag>{t('Paid')}</Tag> : p.late ? <Tag tone="red">{t('Overdue')}</Tag> : <Tag tone="grey">{t('To pay')}</Tag>}
            </div>
          ))}
        </div>
      )}
      <div className="rounded-2xl border border-line p-4">
        <b className="font-semibold">{t('Your EV')}</b>
        <Row label={t('Dealer')} value={o.dealer} />
        <Row label={t('Price')} value={money(o.price)} />
        <Row label={t('Collected on')} value={day(r.start)} />
        <Row label={t('Repayment')} value={t('{n} months', { n: o.months })} />
      </div>
      <p className="text-xs text-mut">{t('You pay your dealer. EV360 shows a payment as paid once the dealer records it.')}</p>
    </Screen>
  );
}
