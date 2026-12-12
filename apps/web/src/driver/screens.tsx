import { useState, type ReactElement } from 'react';
import { api, money, type Catalog, type DriverView, type VType } from '../api';
import { useT } from '../i18n';
import { Battery, Button, Card, Coin, cx, Meter, Row, Tag, VehiclePhoto } from '../ui';
import Service from './service';
import Charge from './charge';

export type ScreenId = 'home' | 'savings' | 'trial' | 'offers' | 'switch' | 'pay' | 'charge' | 'service' | 'plans' | 'own' | 'market';

export interface ScreenProps {
  v: DriverView;
  catalog: Catalog;
  busy: boolean;
  go: (s: ScreenId) => void;
  toast: (msg: string) => void;
  act: (fn: () => Promise<DriverView>, then?: ScreenId, toast?: string) => Promise<void>;
}

type Screen = { title: string; step: string; hint: string; sticker?: string; render: (p: ScreenProps) => ReactElement };

const TRIAL_DAY = 5;

function NeedStep({ text, label, onClick }: { text: string; label: string; onClick: () => void }) {
  const t = useT();
  return (
    <Card tone="soft" className="space-y-3 text-center">
      <p className="text-grab-dark">{t(text)}</p>
      <Button onClick={onClick}>{t(label)}</Button>
    </Card>
  );
}

// ---------- 1. Home ----------
/** Turn a coin log reason into a short, translatable label. */
export const coinReason = (r: string) =>
  r.startsWith('charging at') ? 'Charging at a Grab partner' : r.startsWith('a check-up') ? 'Check-up at a dealer' : r.includes('5-star') ? '5-star rating from a passenger' : r;

function Home({ v, go, act, busy }: ScreenProps) {
  const t = useT();
  const d = v.driver;
  const status: Record<string, [string, ScreenId]> = {
    trial: [t('Day {day} of your {model} trial', { day: TRIAL_DAY, model: v.vehicle.ev_model }), 'trial'],
    offers: [t('Your dealer offers are ready'), 'offers'],
    switched: [t('Offer accepted. Book your handover'), 'switch'],
    paying: [t('Paying {amount} a day from earnings', { amount: money(v.payment?.daily ?? 0, true) }), 'pay'],
    owner: [t('You own your EV. See your next step'), 'own'],
  };
  const nextBooking = v.bookings.find((b) => ['requested', 'confirmed', 'in_progress'].includes(b.status));
  return (
    <>
      <Card>
        <div className="text-mut">{t('Earnings today')}</div>
        <div className="text-3xl font-bold">{money(d.earn_day)} <span className="text-sm font-medium text-mut">· {t('{n} trips', { n: 11 })}</span></div>
      </Card>
      {d.stage === 'interested' ? (
        <Card tone="hero" className="space-y-2">
          <Tag tone="sun">NEW · EV360</Tag>
          <h3 className="text-[22px] font-bold leading-tight">{t('Switch to EV. Try one free for 7 days.')}</h3>
          <p className="text-white/85">{t('See what an EV would save you, using your own Grab trips.')}</p>
          <Button variant="white" onClick={() => go('savings')}>{t('See my savings')}</Button>
        </Card>
      ) : (
        <Card tone="hero" className="space-y-2">
          <Tag tone="sun">EV360</Tag>
          <h3 className="text-xl font-bold leading-tight">{status[d.stage][0]}</h3>
          <Button variant="white" onClick={() => go(status[d.stage][1])}>{t('Continue')}</Button>
        </Card>
      )}
      <Card className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Coin /><b>GrabCoins</b></div>
          <span className="text-2xl font-bold text-sun-dark">{v.coins.balance.toLocaleString()}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] leading-tight">
          {([['Charge at a Grab partner', v.coins.rules.charge], ['Check-up at a dealer', v.coins.rules.checkup], ['5-star rating from a passenger', v.coins.rules.rating]] as const).map(([label, n]) => (
            <div key={label} className="rounded-lg bg-sun-light px-1.5 py-2 text-sun-dark"><b className="block text-sm">+{n}</b>{t(label)}</div>
          ))}
        </div>
        {v.coins.history[0] && <div className="text-xs text-mut">{t('Latest')}: +{v.coins.history[0].amount} · {t(coinReason(v.coins.history[0].reason))}</div>}
        <Button variant="ghost" disabled={busy} onClick={() => act(() => api.rateTrip(), undefined, t('Passenger rated your trip 5 stars · +{n} GrabCoins', { n: v.coins.rules.rating }))}>{t('Finish a trip (demo)')}</Button>
      </Card>
      {v.missions.length > 0 && (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between"><b>{t('Missions from Grab')}</b><Tag tone="sun">{t('New')}</Tag></div>
          {v.missions.map((m) => (
            <div key={m.id} className="space-y-1">
              <div className="flex items-start justify-between gap-2 text-sm">
                <span className={cx('font-semibold', m.done && 'text-mut line-through')}>{m.title}</span>
                <span className="flex shrink-0 items-center gap-1 font-bold text-sun-dark"><Coin size={16} />+{m.coins}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper"><div className={cx('h-full rounded-full', m.done ? 'bg-grab' : 'bg-sun')} style={{ width: `${((m.progress ?? 0) / m.target) * 100}%` }} /></div>
                <span className="text-xs font-semibold text-mut">{m.done ? t('Done') : `${m.progress ?? 0}/${m.target}`}</span>
              </div>
            </div>
          ))}
        </Card>
      )}
      {nextBooking && (
        <Card className="flex items-center gap-3">
          <div className="flex-1"><div className="text-xs font-semibold uppercase tracking-wide text-mut">{t('Upcoming service')}</div><b>{t(nextBooking.service_name)}</b><div className="text-sm text-mut">{nextBooking.center} · {t(nextBooking.slot)}</div></div>
          <Button variant="ghost" className="w-auto" onClick={() => go('service')}>{t('View')}</Button>
        </Card>
      )}
      <Card>
        <div className="flex items-center justify-between"><b>{t('Your vehicle')}</b><Tag>{d.type} · {d.stage === 'paying' || d.stage === 'owner' ? v.vehicle.ev_model : d.old_vehicle}</Tag></div>
        <div className="mt-1 text-sm text-mut">
          {d.stage === 'paying' || d.stage === 'owner' ? t('Electric') : `${t('Petrol / LPG')} · ${d.old_year}`} · {t('about {km} km a day', { km: v.vehicle.km_day })}
        </div>
      </Card>
    </>
  );
}

// ---------- 2. Savings ----------
function Savings({ v, catalog, busy, go, act }: ScreenProps) {
  const t = useT();
  const s = v.savings;
  const canChange = v.driver.stage === 'interested';
  const cheapest = v.market.length ? Math.min(...v.market.map((l) => l.price)) : null;
  return (
    <>
      <div className="text-sm text-mut">{t('Your vehicle type')}</div>
      <div className="grid grid-cols-3 gap-2">
        {catalog.vehicle_types.map((vt) => (
          <button
            key={vt.id}
            disabled={!canChange || busy}
            onClick={() => act(() => api.setType(vt.id as VType))}
            className={cx('rounded-xl border px-2 py-2 text-sm font-semibold', vt.id === v.driver.type ? 'border-grab bg-grab-light text-grab-dark' : 'border-line')}
          >
            {vt.id}<br /><small className="font-normal">{t(vt.label)}</small>
          </button>
        ))}
      </div>
      <Card className="space-y-3">
        <div className="text-sm text-mut">{t('From your last 30 days of trips')}</div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-paper p-3">
            <div className="text-sm font-semibold text-mut">{t('Petrol')}</div>
            <div className="text-xl font-bold">{money(s.fuel_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
          </div>
          <div className="rounded-xl bg-grab-light p-3">
            <div className="text-sm font-semibold text-grab-dark">{t('EV')}</div>
            <div className="text-xl font-bold">{money(s.ev_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
          </div>
        </div>
        <div className="text-center text-3xl font-bold text-grab">+{money(s.save_month)}{t('/month')} <span className="text-lg">{t('saved')}</span></div>
        <div className="space-y-1.5 text-xs text-mut" aria-hidden="true">
          <div className="grid grid-cols-[52px_1fr] items-center gap-2"><span>{t('Petrol')}</span><div className="h-1.5 rounded-full bg-alert" style={{ width: '100%' }} /></div>
          <div className="grid grid-cols-[52px_1fr] items-center gap-2"><span>{t('EV')}</span><div className="h-1.5 rounded-full bg-grab" style={{ width: `${(s.ev_month / s.fuel_month) * 100}%` }} /></div>
        </div>
        <p className="text-xs text-mut">{t('Fuel or electricity plus servicing. Estimates from your km per day.')}</p>
      </Card>
      <div className="px-1 pt-1 text-sm font-bold">{t('What you get')}</div>
      {[
        { title: 'Lower running costs', text: 'Electricity costs much less than petrol for the same km.', tag: t('Save {amount}/month', { amount: money(s.save_month) }) },
        { title: 'Less maintenance', text: 'No oil changes and fewer parts that wear out.', tag: t('Save {amount}/month', { amount: money(Math.max(0, v.vehicle.maint_fuel - v.vehicle.maint_ev)) }) },
        { title: 'Free 7-day trial', text: 'Drive the {model} on real trips before you decide.', tag: t('Free'), vars: { model: v.vehicle.ev_model } },
        { title: 'GrabCoins', text: 'Earn coins for partner charging, dealer check-ups and 5-star ratings.', tag: t('+{n} per charge', { n: v.coins.rules.charge }) },
      ].map((b) => (
        <Card key={b.title} className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <b>{t(b.title)}</b>
            <div className="text-sm text-mut">{t(b.text, b.vars)}</div>
          </div>
          <span className="shrink-0 rounded-full bg-grab-light px-2.5 py-1 text-xs font-bold text-grab-dark">{b.tag}</span>
        </Card>
      ))}
      <Card>
        <div className="flex items-center justify-between"><b>{t('Suggested EV')}</b><Tag>{v.vehicle.ev_model}</Tag></div>
        <Row label={t('Range fits your day')} value={<Tag>{t('Yes')}</Tag>} />
        <Row label={t('Reference price')} value={money(v.vehicle.ev_price)} />
      </Card>
      {cheapest !== null && (
        <button onClick={() => go('market')} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white p-4 text-left">
          <div className="min-w-0 flex-1"><b>{t('Lower budget?')}</b><div className="text-sm text-mut">{t('Certified used from {price}', { price: money(cheapest) })}</div></div>
          <span className="text-mut">›</span>
        </button>
      )}
      {v.driver.stage === 'interested' ? (
        <Button disabled={busy} onClick={() => act(() => api.startTrial(), 'trial', t('Trial booked. Dealers will value your vehicle.'))}>{t('Join the free 7-day trial')}</Button>
      ) : (
        <Button variant="ghost" onClick={() => go('trial')}>{t('Go to my trial')}</Button>
      )}
    </>
  );
}

// ---------- 3. Trial ----------
function Trial({ v, busy, go, act }: ScreenProps) {
  const t = useT();
  if (v.driver.stage === 'interested') {
    return <NeedStep text="Try an EV free for 7 days before you decide." label="Join the free 7-day trial" onClick={() => act(() => api.startTrial(), 'trial')} />;
  }
  const vt = v.vehicle;
  const saved = (v.savings.save_month * TRIAL_DAY) / 30;
  const got = v.offers.length;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>{t('{model} trial', { model: vt.ev_model })}</b><Tag tone="sun">{t('Day {day} of 7', { day: TRIAL_DAY })}</Tag></div>
        <div className="my-3"><Meter pct={(TRIAL_DAY / 7) * 100} color="bg-white" track="bg-white/30" /></div>
        <div className="text-white/85">{t('You saved so far')}</div>
        <div className="text-3xl font-bold">{money(saved)}</div>
      </Card>
      <Card>
        <Row label={t('Fuel you’d have paid')} value={money((vt.fuel_month * TRIAL_DAY) / 30)} />
        <Row label={t('Charging paid (KHQR)')} value={money((vt.elec_month * TRIAL_DAY) / 30)} />
        <Row label={t('Trips · earnings')} value={`98 · ${money(v.driver.earn_day * TRIAL_DAY)}`} />
      </Card>
      <Card>
        <div className="flex items-center justify-between">
          <b>{t('Your {vehicle} valuation', { vehicle: v.driver.old_vehicle })}</b>
          <Tag tone={got >= v.expected_offers ? 'green' : 'sun'}>{t('{got} of {total} dealers', { got, total: v.expected_offers })}</Tag>
        </div>
        <p className="mt-1 text-sm text-mut">
          {got >= v.expected_offers
            ? t('All dealers have sent an offer. Compare them side by side.')
            : t('Dealers are inspecting your {year} {vehicle}. Offers arrive live.', { year: v.driver.old_year, vehicle: v.driver.old_vehicle })}
        </p>
      </Card>
      <Button variant="ghost" onClick={() => go('charge')}>{t('Find a charger')}</Button>
      <Button disabled={busy} onClick={() => go('offers')}>{t('See my day-7 offers')}</Button>
    </>
  );
}

// ---------- 4. Offers ----------
function Offers({ v, busy, go, act }: ScreenProps) {
  const t = useT();
  if (v.driver.stage === 'interested') {
    return <NeedStep text="Offers come after the free trial." label="Join the free 7-day trial" onClick={() => act(() => api.startTrial(), 'trial')} />;
  }
  const waiting = Math.max(0, v.expected_offers - v.offers.length);
  const decided = !!v.accepted;
  return (
    <>
      <Card>
        <div className="flex items-center justify-between"><b>{t('Affordability check')}</b><Tag>{t('Passed')}</Tag></div>
        <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
        <Row label={t('Existing loan repayments')} value={`${money(v.driver.debt_day, true)}${t('/day')}`} />
        <Row label={t('Max new installment (30% cap)')} value={`${money(v.cap, true)}${t('/day')}`} />
        <p className="mt-1 text-xs text-mut">{t('Your Grab Work Record replaces a credit history.')}</p>
      </Card>
      {v.offers.map((o, i) => (
        <Card key={o.id} className={cx('space-y-2', o.status === 'accepted' && 'border-grab ring-1 ring-grab', o.status === 'declined' && 'opacity-50')}>
          <VehiclePhoto type={o.type} model={o.ev_model} label={o.ev_model} />
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="text-lg">{o.dealer}</b>
              <div className="text-sm text-mut">{o.ev_model} · {t('{n} months', { n: o.months })}</div>
            </div>
            {o.status === 'accepted' ? <Tag>{t('Accepted')}</Tag> : i === 0 && !decided ? <Tag tone="sun">{t('Best value')}</Tag> : null}
          </div>
          <Row label={t('Price')} value={money(o.price)} />
          <Row label={t('Your {vehicle} trade-in', { vehicle: v.driver.old_vehicle })} value={<span className="text-grab">−{money(o.tradein_value)}</span>} />
          <div className={cx('rounded-xl px-3 py-2', o.affordable ? 'bg-grab-light' : 'bg-[#fde8e2]')}>
            <div className="text-xl font-bold">{money(o.daily, true)}{t('/day')}</div>
            <div className={cx('text-sm', o.affordable ? 'text-grab-dark' : 'text-alert')}>
              {o.affordable
                ? t('under your 30% cap ({cap}/day)', { cap: money(v.cap, true) })
                : t('above your 30% cap ({cap}/day)', { cap: money(v.cap, true) })}
            </div>
          </div>
          {!decided && o.affordable && (
            <Button disabled={busy} onClick={() => act(() => api.acceptOffer(o.id), 'switch', t('Offer from {dealer} accepted', { dealer: o.dealer }))}>{t('Accept offer')}</Button>
          )}
        </Card>
      ))}
      {waiting > 0 && !decided && (
        <Card className="border-dashed">
          <span className="text-sm text-mut">{t('Waiting for {n} more dealer(s) to send an offer…', { n: waiting })}</span>
        </Card>
      )}
      {decided && <Button onClick={() => go('switch')}>{t('Book the handover')}</Button>}
    </>
  );
}

// ---------- 5. Switch ----------
function Switch({ v, busy, go, act }: ScreenProps) {
  const t = useT();
  const [slot, setSlot] = useState(v.driver.handover_slot ?? '');
  if (!v.accepted) return <NeedStep text="Pick a dealer offer first." label="See my offers" onClick={() => go('offers')} />;
  const done = v.driver.stage === 'paying' || v.driver.stage === 'owner';
  return (
    <>
      <Card>
        <div className="flex items-center justify-between"><b>{v.accepted.dealer}</b><Tag>{t('Offer accepted')}</Tag></div>
        <div className="text-sm text-mut">{v.accepted.ev_model} · {t('trade in your {vehicle}', { vehicle: v.driver.old_vehicle })}</div>
      </Card>
      <div className="text-sm text-mut">{t('Pick a handover time')}</div>
      <div className="grid grid-cols-3 gap-2">
        {['Thu 9:00', 'Thu 14:00', 'Fri 9:00'].map((s) => (
          <button key={s} disabled={done} onClick={() => setSlot(s)} className={cx('rounded-xl border py-2 text-sm font-semibold', slot === s ? 'border-grab bg-grab-light text-grab-dark' : 'border-line')}>{t(s)}</button>
        ))}
      </div>
      <Card className="space-y-1.5 text-sm">
        <b className="text-base">{t('At the handover')}</b>
        {['Old vehicle papers transferred, value used as down payment', 'EV registered with an EV plate', 'Insurance starts the same day', 'Grab vehicle profile updated automatically'].map((x) => (
          <div key={x} className="border-l-2 border-grab pl-2.5">{t(x)}</div>
        ))}
      </Card>
      {done
        ? <Button onClick={() => go('pay')}>{t('Go to My EV')}</Button>
        : <Button disabled={!slot || busy} onClick={() => act(() => api.handover(slot), 'pay', t('Handover booked. Welcome to EV360 Care!'))}>{t('Confirm handover')}</Button>}
    </>
  );
}

// ---------- 6. Pay & drive ----------
function Pay({ v, busy, go, act }: ScreenProps) {
  const t = useT();
  if (!v.payment || !['paying', 'owner'].includes(v.driver.stage)) {
    return <NeedStep text="Your daily payments start after the handover." label={v.accepted ? 'Book the handover' : 'See my offers'} onClick={() => go(v.accepted ? 'switch' : 'offers')} />;
  }
  const p = v.payment;
  const pct = (p.paid_days / p.total_days) * 100;
  const share = (p.daily / v.driver.earn_day) * 100;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>{v.accepted?.ev_model}</b><Tag tone="sun">{v.driver.stage === 'owner' ? t('Paid off') : t('Paying')}</Tag></div>
        <div className="mt-2 text-white/85">{t('Daily installment')}</div>
        <div className="text-3xl font-bold">{money(p.daily, true)}<span className="text-base font-medium">{t('/day')}</span></div>
        <div className="mt-3"><Meter pct={pct} color="bg-white" track="bg-white/30" /></div>
        <div className="mt-1 text-sm text-white/85">{t('{paid} of {total} working days paid', { paid: p.paid_days, total: p.total_days })}</div>
      </Card>
      <Card>
        <b>{t('Today')}</b>
        <Row label={t('Earnings')} value={money(v.driver.earn_day)} />
        <Row label={t('Installment (auto)')} value={`−${money(p.daily, true)}`} />
        <Row label={t('EV360 Care fee')} value={<Tag tone="green">{t('Free')}</Tag>} />
        <Row label={t('Share of earnings')} value={<Tag tone={share <= 30 ? 'green' : 'red'}>{t('{pct}% · under 30% cap', { pct: share.toFixed(0) })}</Tag>} />
      </Card>
      {v.plan && (
        <Card className="flex items-center gap-3">
          <div className="flex-1"><b>{v.plan.name}</b><div className="text-sm text-mut">{v.plan.gets.slice(1, 3).map((g) => t(g)).join(' · ')}</div></div>
          <Button variant="ghost" className="w-auto" onClick={() => go('plans')}>{t('Plans')}</Button>
        </Card>
      )}
      {v.driver.stage === 'paying' && (
        <Button variant="ghost" disabled={busy} onClick={() => act(() => api.payOff(), 'own', t('Two years later… paid off!'))}>{t('Demo: skip 2 years and pay it off')}</Button>
      )}
    </>
  );
}

// ---------- 8. Plans ----------
function Plans({ v, catalog, busy, act }: ScreenProps) {
  const t = useT();
  return (
    <>
      <p className="text-sm text-mut">{t('One plan for each part of the EV lifecycle. Drivers pay little; dealers and partners pay when something happens.')}</p>
      {catalog.plans.map((p) => {
        const mine = v.plan?.id === p.id;
        return (
          <Card key={p.id} className={cx(mine && 'border-grab ring-1 ring-grab')}>
            <div className="flex items-center justify-between"><b className="text-lg">{p.name}</b>{mine ? <Tag>{t('Your plan')}</Tag> : <Tag tone="grey">{t(p.steps.split(' · ')[0])}</Tag>}</div>
            <div className="text-sm text-mut">{t(p.audience)}</div>
            <ul className="my-2 list-disc space-y-1 pl-5 text-sm marker:text-grab">
              {p.gets.map((g) => <li key={g}>{t(g)}</li>)}
            </ul>
            <Row label={t('You pay')} value={t(p.driver_pays)} />
            <div className="mt-2 rounded-lg bg-paper px-3 py-2 text-xs"><b>{t('Example:')}</b> {t(p.example)}</div>
            {!mine && p.id !== 'fleet' && (
              <Button variant="ghost" className="mt-2" disabled={busy} onClick={() => act(() => api.setPlan(p.id), undefined, t('Switched to {plan}', { plan: p.name }))}>{t('Choose {plan}', { plan: p.name })}</Button>
            )}
          </Card>
        );
      })}
    </>
  );
}

// ---------- 9. Own it, resell, upgrade ----------
function Own({ v, busy, go, act }: ScreenProps) {
  const t = useT();
  if (v.driver.stage !== 'owner') {
    return v.driver.stage === 'paying'
      ? <NeedStep text="This unlocks when the loan is paid off." label="Demo: skip 2 years and pay it off" onClick={() => act(() => api.payOff(), 'own')} />
      : <NeedStep text="This unlocks after you switch and pay off your EV." label="Start from savings" onClick={() => go('savings')} />;
  }
  const l = v.my_listing;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>{t('Battery health certificate')}</b><Tag tone="sun">{t('Verified by Grab')}</Tag></div>
        <div className="mt-2 text-4xl font-bold">{v.driver.battery_health}%</div>
        <div className="text-sm text-white/85">{v.accepted?.ev_model} · {t('from 2 years of real trip and charging data')}</div>
      </Card>
      <Card>
        <b>{t('Upgrade offer')}</b>
        <p className="text-sm text-mut">{t('Trade up to the newest {model}. Your current EV becomes the down payment again.', { model: v.vehicle.ev_model })}</p>
      </Card>
      {!l ? (
        <Button disabled={busy} onClick={() => act(() => api.resell(), undefined, t('Listed through your dealer. Waiting for Grab’s battery check.'))}>{t('Sell my EV through {dealer}', { dealer: v.accepted?.dealer ?? '' })}</Button>
      ) : (
        <Card>
          <div className="flex items-center justify-between"><b>{t('Your listing')}</b>
            <Tag tone={l.status === 'pending' ? 'sun' : l.status === 'rejected' ? 'red' : 'green'}>
              {l.status === 'pending' ? t('Waiting for Grab check') : l.status === 'certified' ? t('Live in marketplace') : t(l.status)}
            </Tag>
          </div>
          <Row label={`${l.year} ${l.model}`} value={money(l.price)} />
          <Row label={t('Battery')} value={<Battery pct={l.battery} />} />
          <p className="mt-1 text-xs text-mut">{t('The next driver buys it with daily payments and starts at step 1. The loop closes.')}</p>
        </Card>
      )}
      <Card tone="soft" className="flex items-center gap-3">
        <div className="flex-1"><b>{t('Refer a friend')}</b><div className="text-sm text-grab-dark">{t('Earn $20 when they switch')}</div></div>
        <Tag>{t('Share')}</Tag>
      </Card>
    </>
  );
}

// ---------- 10. Used EV marketplace ----------
function Market({ v, busy, act }: ScreenProps) {
  const t = useT();
  return (
    <>
      <p className="text-sm text-mut">{t('Certified second-hand {kind} from dealers. Every battery is checked by Grab against trip data.', { kind: t(v.vehicle.label) })}</p>
      {v.market.length === 0 && <Card className="text-center text-mut">{t('No certified listings yet.')}</Card>}
      {v.market.map((l) => {
        const mine = l.reserved_by === v.driver.id;
        const save = Math.round((1 - l.price / v.vehicle.ev_price) * 100);
        return (
          <Card key={l.id} className={cx(mine && 'border-grab ring-1 ring-grab')}>
            <VehiclePhoto type={l.type} model={l.model} label={`${l.year} ${l.model}`} className="mb-2 h-28 w-full" />
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2"><b>{l.year} {l.model}</b><Tag>{t('Certified')}</Tag></div>
                <div className="text-sm text-mut">{l.dealer} · {l.km.toLocaleString()} km</div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <Battery pct={l.battery} />
              <span className="text-right"><b className="text-lg">{money(l.price)}</b><small className="block text-xs text-mut">{t('{pct}% below new', { pct: save })}</small></span>
            </div>
            <Row label={t('From, over {n} months (10% down)', { n: l.months })} value={`${money(l.daily, true)}${t('/day')}`} />
            {mine
              ? <div className="mt-2"><Tag tone="sun">{t('Test ride booked')}</Tag></div>
              : <Button className="mt-2" variant="ghost" disabled={busy} onClick={() => act(() => api.reserve(l.id), undefined, t('Test ride booked at {dealer}', { dealer: l.dealer }))}>{t('Book a test ride')}</Button>}
          </Card>
        );
      })}
    </>
  );
}

export const SCREENS: Record<ScreenId, Screen> = {
  home: { title: 'Today', step: 'Interest & savings check', hint: 'Pop-up in Grab Driver', sticker: '01-savings-check', render: Home },
  savings: { title: 'My EV savings', step: 'Savings from my trips', hint: 'Fuel vs electricity', sticker: '02-savings-trips', render: Savings },
  trial: { title: 'Free trial', step: 'Free 7-day trial', hint: 'Dealers value the old vehicle', sticker: '02-free-trial', render: Trial },
  offers: { title: 'Day 7 · Your offers', step: 'Plan & offer, day 7', hint: '30% check, live dealer offers', sticker: '03-plan-offer', render: Offers },
  switch: { title: 'Switch & register', step: 'Switch & register', hint: 'Book the handover', sticker: '04-switch-register', render: Switch },
  pay: { title: 'My EV', step: 'Pay & drive', hint: 'Daily installment from earnings', sticker: '05-pay-drive', render: Pay },
  charge: { title: 'Charge', step: 'Charge', hint: 'Map, KHQR payment', sticker: '06-charge', render: Charge },
  service: { title: 'Service center', step: 'Service & repair', hint: 'Book a partner service center', sticker: '08-service-repair', render: Service },
  plans: { title: 'Service plans', step: 'Care & service plans', hint: 'Start, Care, Next, Fleet', sticker: '07-care-insure', render: Plans },
  own: { title: 'Own it', step: 'Own, resell, upgrade', hint: 'Battery certificate, resale', sticker: '08-own-it', render: Own },
  market: { title: 'Used EVs', step: 'Used EV marketplace', hint: 'Certified second-hand EVs', sticker: '09-resell-upgrade', render: Market },
};
