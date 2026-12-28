import { useState, type ReactNode } from 'react';
import { type EvChoice, api, dateTime, money, type DriverView } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Meter, Row, Tag, VehiclePhoto } from '../ui';

export interface ScreenProps {
  v: DriverView;
  busy: boolean;
  page: number;
  setPage: (n: number) => void;
  ev: EvChoice | null;
  pickEv: (id: string) => void;
  go: (step: 'savings' | 'offers' | 'handover') => void;
  act: (fn: () => Promise<DriverView>) => Promise<void>;
}

/** The page body, with the main buttons held at the bottom as in the design. */
function Screen({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const t = useT();
  return (
    <>
      <div className="flex-1 space-y-4 px-5 pt-3 pb-6">{children}
        <p className="pt-2 text-center text-[11px] text-mut">{t('Team concept for Grab × DICHI Techpreneur 2.0. Not an official Grab product.')}</p>
      </div>
      {actions && <div className="sticky bottom-0 space-y-2 border-t border-line bg-white px-5 pt-3 pb-6">{actions}</div>}
    </>
  );
}

const Title = ({ children }: { children: ReactNode }) => <h1 className="text-2xl leading-8 font-bold tracking-tight">{children}</h1>;

function Steps({ n, label }: { n: number; label: string }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <div className="flex gap-2 text-sm"><b className="shrink-0 font-semibold text-brand-dark">{t('Step {n} of {total}', { n, total: 3 })}</b><span className="text-mut">{label}</span></div>
      <div className="flex gap-1">{[1, 2, 3].map((i) => <div key={i} className={cx('h-1 flex-1 rounded-full', i <= n ? 'bg-brand' : 'bg-line')} />)}</div>
    </div>
  );
}

/** A value already known about the driver, drawn like the design's form fields. */
function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{label}</div>
      <div className="flex h-12 items-center rounded-lg border border-[#8a919e] px-3 text-base">{value}</div>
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

function EvCard({ e, on, pick }: { e: EvChoice; on: boolean; pick: () => void }) {
  const t = useT();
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
          {e.covers_day === false && <div className="text-xs text-sun-dark">{t('Less range than your usual day')}</div>}
        </div>
      </div>
    </button>
  );
}

/** The one question the driver app cannot answer. Asked per month, as people pay loans, and kept per working day. */
function OtherLoans({ now, busy, save }: { now: number; busy: boolean; save: (perDay: number) => void }) {
  const t = useT();
  const [open, setOpen] = useState(now > 0);
  const [month, setMonth] = useState(now > 0 ? String(Math.round(now * 26)) : '');
  const chip = (on: boolean) => cx('min-h-11 flex-1 rounded-xl border font-semibold', on ? 'border-brand-dark bg-brand-light text-brand-dark' : 'border-line text-mut');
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
export function Savings({ v, busy, act, page, setPage, go, ev, pickEv }: ScreenProps) {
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
        <Title>{t('Is this right?')}</Title>
        <p className="text-sm text-mut">{t('Your driver app filled this in for you.')}</p>
        <VehiclePhoto type={v.driver.type} ev={false} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Your vehicle')} value={v.driver.old_vehicle} />
          <Field label={t('Year')} value={v.driver.old_year} />
        </div>
        {tradein !== undefined && <Field label={t('Estimated trade-in value')} value={money(tradein)} />}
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
        <OtherLoans now={v.driver.other_debt_day} busy={busy} save={(perDay) => act(() => api.setLoans(perDay))} />
        <p className="text-sm text-mut">{t('The dealer confirms the final trade-in value after checking your vehicle.')}</p>
      </Screen>
    );
  }

  if (page === 2) {
    const shown = v.evs.filter((e) => allTypes || e.type === v.driver.type || e.id === ev?.id);
    return (
      <Screen actions={<Button disabled={!ev} onClick={() => setPage(3)}>{t('Continue')}</Button>}>
        <Steps n={2} label={t('Choose your EV')} />
        <Title>{t('Choose your EV')}</Title>
        {allTypes && <p className="rounded-xl bg-sun-light p-3 text-sm text-sun-dark">{t('A different vehicle type may need another driving licence and another service type in your driver app. Check this first.')}</p>}
        {shown.length === 0 && <Card className="text-mut">{t('No EV of your type is in stock right now.')}</Card>}
        {shown.map((e) => <EvCard key={e.id} e={e} on={e.id === ev?.id} pick={() => pickEv(e.id)} />)}
        {!allTypes && <Button variant="ghost" onClick={() => setAllTypes(true)}>{t('I want to change vehicle type')}</Button>}
        {ev && <Saving ev={ev} measured={!!v.usage} />}
      </Screen>
    );
  }

  const plan = ev?.plan;
  const why = NO_PLAN[ev?.reason ?? 'no_product'];
  return (
    <Screen actions={<Button disabled={busy || !plan} onClick={() => ev && act(() => api.requestOffers(ev.id))}>{t('Send to dealers')}</Button>}>
      <Steps n={3} label={t('Your repayment plan')} />
      <Title>{t('Your repayment plan')}</Title>
      {ev && !plan && (
        <p className="rounded-xl bg-[#fde8e2] p-4 text-alert">{t(why, { earn: money(ev.need ?? 0), n: ev.need ?? 0, have: v.driver.months_driving })}</p>
      )}
      {ev && plan && (
        <>
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <Row label={ev.model} value={money(plan.price)} />
            <Row label={t('Estimated trade-in value')} value={`−${money(plan.tradein_value)}`} />
            {plan.cash_down > 0 && <Row label={t('Cash you pay at the start')} value={`−${money(plan.cash_down)}`} />}
            <div className="border-t border-line" />
            <Row label={t('Remaining balance')} value={<span className="text-xl">{money(plan.balance)}</span>} />
          </div>
          <div className={cx('rounded-xl border p-4', plan.fits ? 'border-brand-dark bg-brand-light' : 'border-alert bg-[#fde8e2]')}>
            <div className="text-2xl font-bold">{money(plan.monthly, true)}{t('/month')}</div>
            <div className="text-sm">{t('{n} months', { n: plan.months })} · {money(plan.daily, true)}{t('/day')}</div>
            <div className="mt-1 text-xs text-mut">{plan.product}</div>
          </div>
          <p className={cx('text-sm', plan.fits ? 'text-brand-dark' : 'text-alert')}>
            {plan.fits
              ? t('This is the shortest plan that stays under your {pct}% limit ({cap}/day).', { pct: plan.share_pct, cap: money(plan.cap, true) })
              : plan.cap <= 0
                ? t('Your current loan repayments already use your whole {pct}% limit, so no new payment fits yet. Pay down a loan first.', { pct: plan.share_pct })
                : t('Even over {n} months this is {daily} a day, above your limit of {cap}. You need a price {gap} lower, or a higher trade-in. Dealers can still send you offers.', { n: plan.months, daily: money(plan.daily, true), cap: money(plan.cap, true), gap: money(plan.short_by) })}
          </p>
          <div>
            <Row label={t('Yearly fee')} value={`${plan.fee_pct}%`} />
            <Row label={t('Total fee over {n} months', { n: plan.months })} value={money(plan.total_fee)} />
            <Row label={t('Estimated saving')} value={`${money(ev.savings.save_month)}${t('/month')}`} />
            <Row label={t('Payment minus saving')} value={`${money(plan.monthly - ev.savings.save_month, true)}${t('/month')}`} />
          </div>
          <p className="rounded-xl bg-mint p-3 text-xs text-forest">{t('This is an estimate. The dealer confirms the final trade-in value and price.')}</p>
        </>
      )}
    </Screen>
  );
}

export function Offers({ v, busy, act, go }: ScreenProps) {
  const t = useT();
  const best = v.offers[0];
  return (
    <Screen actions={v.accepted ? <Button onClick={() => go('handover')}>{t('Continue')}</Button> : undefined}>
      <Title>
        {best ? t('{dealer} offers {value} for your {vehicle}', { dealer: (v.accepted ?? best).dealer, value: money((v.accepted ?? best).tradein_value), vehicle: v.driver.old_vehicle })
          : t('Waiting for dealers. Their offers will appear here.')}
      </Title>
      {!best && <img src="/vehicles/hero.jpg" alt="" className="w-full rounded-2xl" />}
      <div className="rounded-2xl border border-line p-4">
        <b className="font-semibold">{t('Affordability check')}</b>
        <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
        <Row label={t('Existing loan repayments')} value={`${money(v.driver.debt_day + v.driver.other_debt_day, true)}${t('/day')}`} />
        <Row label={t('Max new installment ({pct}% cap)', { pct: v.share_pct })} value={`${money(v.cap, true)}${t('/day')}`} />
      </div>
      {v.offers.map((o, i) => (
        <div key={o.id} className={cx('space-y-2 rounded-2xl border p-4', o.status === 'accepted' ? 'border-brand-dark bg-brand-light' : 'border-line', o.status === 'declined' && 'opacity-50')}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="text-base font-semibold">{o.dealer}</b>
              <div className="text-sm text-mut">{o.ev_model} · {t('{n} months', { n: o.months })}</div>
            </div>
            {o.status === 'accepted' ? <Tag>{t('Accepted')}</Tag> : !v.accepted && v.offers.length > 1 && i === 0 && o.affordable ? <Tag tone="sun">{t('Lowest daily cost')}</Tag> : null}
          </div>
          <Row label={t('Price')} value={money(o.price)} />
          <Row label={t('Your {vehicle} trade-in', { vehicle: v.driver.old_vehicle })} value={`−${money(o.tradein_value)}`} />
          {o.cash_down > 0 && <Row label={t('Cash you pay at the start')} value={`−${money(o.cash_down)}`} />}
          <div className="border-t border-line" />
          <Row label={t('Remaining balance')} value={<span className="text-xl">{money(o.balance)}</span>} />
          <div className={cx('rounded-xl px-3 py-2', o.affordable ? 'bg-mint' : 'bg-[#fde8e2]')}>
            <div className="text-xl font-bold">{money(o.daily, true)}{t('/day')} <span className="text-sm font-medium text-mut">{money(o.monthly, true)}{t('/month')}</span></div>
            <div className={cx('text-sm', o.affordable ? 'text-brand-dark' : 'text-alert')}>
              {t(o.affordable ? 'under your {pct}% cap ({cap}/day)' : 'above your {pct}% cap ({cap}/day)', { pct: o.share_pct, cap: money(o.cap, true) })}
            </div>
            <div className="text-xs text-mut">{t('Working days only, with the {fee}% yearly fee', { fee: o.fee_pct })}</div>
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
      {v.offers.length > 0 && !v.accepted && <p className="text-xs text-mut">{t('The dealer confirms the final trade-in value after checking your vehicle.')}</p>}
    </Screen>
  );
}

export function Handover({ v, busy, act }: ScreenProps) {
  const t = useT();
  const [at, setAt] = useState('');
  const [change, setChange] = useState(false);
  const { handover_at, handover_ok, stage } = v.driver;
  if (!v.accepted) return null;
  return (
    <Screen>
      {/* the handover scene shows a tuk-tuk, so other types get their own vehicle */}
      {v.accepted.type === '3W'
        ? <img src="/vehicles/handover-3w.jpg" alt="" className="aspect-video w-full rounded-xl object-cover" />
        : <VehiclePhoto type={v.accepted.type} label={v.accepted.ev_model} />}
      <Card>
        <div className="flex items-center justify-between"><b>{v.accepted.dealer}</b><Tag>{t('Offer accepted')}</Tag></div>
        <div className="text-sm text-mut">{v.accepted.ev_model} · {money(v.accepted.daily, true)}{t('/day')}</div>
      </Card>
      {handover_at && !change ? (
        <Card tone="soft" className="space-y-1 text-center">
          <div className="text-sm text-brand-dark">{t(stage === 'completed' ? 'You have your EV' : handover_ok ? 'Handover confirmed by the dealer' : 'Your proposed handover time')}</div>
          <div className="text-xl font-bold">{dateTime(handover_at)}</div>
          <div className="text-sm text-mut">{t(stage === 'completed' ? 'Trade-in completed. Drive safely!' : handover_ok ? 'Bring your old vehicle and its papers.' : 'Waiting for the dealer to confirm.')}</div>
          {stage === 'handover' && !handover_ok && <button className="min-h-11 px-3 text-sm font-semibold text-brand-dark underline" onClick={() => setChange(true)}>{t('Pick another time')}</button>}
        </Card>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => api.proposeHandover(new Date(at).toISOString())); setChange(false); }}>
          <label className="block text-sm font-semibold">{t('Pick a handover time')}
            <input type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-base font-normal" />
          </label>
          <Button disabled={!at || busy}>{t('Send to the dealer')}</Button>
        </form>
      )}
    </Screen>
  );
}
