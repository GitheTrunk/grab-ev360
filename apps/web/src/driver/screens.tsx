import { useState, type ReactNode } from 'react';
import { api, dateTime, money, type DriverView } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Meter, Row, Tag, VehiclePhoto } from '../ui';

export interface ScreenProps {
  v: DriverView;
  busy: boolean;
  page: number;
  setPage: (n: number) => void;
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

/** What an EV could save. Before asking dealers, it is three short screens: your vehicle, the EV, the plan. */
export function Savings({ v, busy, act, page, setPage, go }: ScreenProps) {
  const t = useT();
  const s = v.savings;
  const plan = v.plan;

  const saving = (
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
      <div className="text-center text-2xl font-bold text-brand-dark">+{money(s.save_month)}{t('/month')} <span className="text-base">{t('saved')}</span></div>
      <Meter pct={(s.ev_month / s.fuel_month) * 100} />
      <p className="text-xs text-mut">{t(v.usage ? 'This is an estimate based on your recorded trips and fuel spend.' : 'This is an estimate based on typical costs for your vehicle type.')}</p>
    </div>
  );

  if (v.driver.stage !== 'new') {
    return (
      <Screen actions={<Button onClick={() => go('offers')}>{t('See offers')}</Button>}>
        <Title>{t('Your savings')}</Title>
        {saving}
      </Screen>
    );
  }

  if (page === 1) {
    return (
      <Screen actions={<Button onClick={() => setPage(2)}>{t('Continue')}</Button>}>
        <Steps n={1} label={t('Your vehicle')} />
        <p className="text-mut">{t('Hello, {name}', { name: v.driver.name })}</p>
        <Title>{t('Tell us about your vehicle')}</Title>
        <VehiclePhoto type={v.vehicle.id} ev={false} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Your vehicle')} value={v.driver.old_vehicle} />
          <Field label={t('Year')} value={v.driver.old_year} />
        </div>
        {plan && <Field label={t('Estimated trade-in value')} value={money(plan.tradein_value)} />}
        {v.usage && (
          <div className="rounded-2xl border border-line p-4">
            <b className="font-semibold">{t('Your last {n} working days', { n: v.usage.days })}</b>
            <Row label={t('Trips a day')} value={v.usage.trips_day} />
            <Row label={t('Distance a day')} value={t('about {n} km', { n: v.usage.km_day })} />
            <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
            <p className="text-xs text-mut">{t('Test data for this demo, not real driver records.')}</p>
          </div>
        )}
        <p className="text-sm text-mut">{t('The dealer confirms the final trade-in value after checking your vehicle.')}</p>
      </Screen>
    );
  }

  if (page === 2) {
    return (
      <Screen actions={<Button onClick={() => setPage(3)}>{t('Continue')}</Button>}>
        <Steps n={2} label={t('Choose your EV')} />
        <Title>{t('Choose your EV')}</Title>
        <div className="overflow-hidden rounded-2xl border border-brand-dark">
          <VehiclePhoto type={v.vehicle.id} className="h-48 w-full rounded-none" />
          <div className="space-y-1 border-t border-line p-3">
            <div className="flex items-center justify-between gap-2"><span className="text-base font-semibold">{v.vehicle.ev_model}</span><span className="text-base font-semibold">{money(v.vehicle.ev_price)}</span></div>
            {v.vehicle.range_km != null && <div className="text-sm text-mut"><span className="text-brand">⚡</span> {t('about {n} km', { n: v.vehicle.range_km })}</div>}
          </div>
        </div>
        {saving}
      </Screen>
    );
  }

  return (
    <Screen actions={<Button disabled={busy} onClick={() => act(() => api.requestOffers(v.driver.id))}>{t('Send to dealers')}</Button>}>
      <Steps n={3} label={t('Your repayment plan')} />
      <Title>{t('Your repayment plan')}</Title>
      {plan && (
        <>
          <div className="space-y-2 rounded-2xl border border-line p-4">
            <Row label={v.vehicle.ev_model} value={money(plan.price)} />
            <Row label={t('Estimated trade-in value')} value={`−${money(plan.tradein_value)}`} />
            <div className="border-t border-line" />
            <Row label={t('Remaining balance')} value={<span className="text-xl">{money(plan.price - plan.tradein_value)}</span>} />
          </div>
          <div className={cx('rounded-xl border p-4', plan.fits ? 'border-brand-dark bg-brand-light' : 'border-alert bg-[#fde8e2]')}>
            <div className="text-2xl font-bold">{money(plan.monthly, true)}{t('/month')}</div>
            <div className="text-sm">{t('{n} months', { n: plan.months })} · {money(plan.daily, true)}{t('/day')}</div>
          </div>
          <p className={cx('text-sm', plan.fits ? 'text-brand-dark' : 'text-alert')}>
            {plan.fits
              ? t('This is the shortest plan that stays under your 30% limit ({cap}/day).', { cap: money(v.cap, true) })
              : v.cap <= 0
                ? t('Your current loan repayments already use your whole 30% limit, so no new payment fits yet. Pay down a loan first.')
                : t('Even over {n} months this is {daily} a day, above your limit of {cap}. You need a price {gap} lower, or a higher trade-in. Dealers can still send you offers.', { n: plan.months, daily: money(plan.daily, true), cap: money(v.cap, true), gap: money(plan.short_by) })}
          </p>
          <div>
            <Row label={t('Estimated saving')} value={`${money(s.save_month)}${t('/month')}`} />
            <Row label={t('Payment minus saving')} value={`${money(plan.monthly - s.save_month, true)}${t('/month')}`} />
          </div>
          <p className="rounded-xl bg-mint p-3 text-xs text-forest">{t('Estimate only, before interest. The dealer confirms the final trade-in value and price.')}</p>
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
        <Row label={t('Existing loan repayments')} value={`${money(v.driver.debt_day, true)}${t('/day')}`} />
        <Row label={t('Max new installment (30% cap)')} value={`${money(v.cap, true)}${t('/day')}`} />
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
          <div className="border-t border-line" />
          <Row label={t('Remaining balance')} value={<span className="text-xl">{money(o.price - o.tradein_value)}</span>} />
          <div className={cx('rounded-xl px-3 py-2', o.affordable ? 'bg-mint' : 'bg-[#fde8e2]')}>
            <div className="text-xl font-bold">{money(o.daily, true)}{t('/day')}</div>
            <div className={cx('text-sm', o.affordable ? 'text-brand-dark' : 'text-alert')}>
              {t(o.affordable ? 'under your 30% cap ({cap}/day)' : 'above your 30% cap ({cap}/day)', { cap: money(v.cap, true) })}
            </div>
            <div className="text-xs text-mut">{t('Working days only, before interest')}</div>
          </div>
          {!v.accepted && !o.affordable && (
            <p className="text-sm text-alert">
              {o.months_needed === null
                ? t('Your current loan payments already use your 30% limit.')
                : t('To fit your limit, ask the dealer for {n} months or more, or a lower price.', { n: o.months_needed })}
            </p>
          )}
          {!v.accepted && o.affordable && <Button disabled={busy} onClick={() => act(() => api.acceptOffer(v.driver.id, o.id))}>{t('Accept offer')}</Button>}
        </div>
      ))}
      {v.offers.length > 0 && !v.accepted && <p className="text-xs text-mut">{t('The dealer confirms the final trade-in value after checking your vehicle.')}</p>}
    </Screen>
  );
}

export function Handover({ v, busy, act }: ScreenProps) {
  const t = useT();
  const [at, setAt] = useState('');
  const { handover_at } = v.driver;
  if (!v.accepted) return null;
  return (
    <Screen>
      {/* the handover scene shows a tuk-tuk, so other types get their own vehicle */}
      {v.vehicle.id === '3W'
        ? <img src="/vehicles/handover-3w.jpg" alt="" className="aspect-video w-full rounded-xl object-cover" />
        : <VehiclePhoto type={v.vehicle.id} label={v.accepted.ev_model} />}
      <Card>
        <div className="flex items-center justify-between"><b>{v.accepted.dealer}</b><Tag>{t('Offer accepted')}</Tag></div>
        <div className="text-sm text-mut">{v.accepted.ev_model} · {money(v.accepted.daily, true)}{t('/day')}</div>
      </Card>
      {handover_at ? (
        <Card tone="soft" className="space-y-1 text-center">
          <div className="text-sm text-brand-dark">{t('Your proposed handover time')}</div>
          <div className="text-xl font-bold">{dateTime(handover_at)}</div>
        </Card>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => api.proposeHandover(v.driver.id, new Date(at).toISOString())); }}>
          <label className="block text-sm font-semibold">{t('Pick a handover time')}
            <input type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-base font-normal" />
          </label>
          <Button disabled={!at || busy}>{t('Send to the dealer')}</Button>
        </form>
      )}
    </Screen>
  );
}
