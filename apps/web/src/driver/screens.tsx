import { useState, type ReactElement } from 'react';
import { api, money, type Catalog, type DriverView, type VType } from '../api';
import { Battery, Button, Card, cx, Meter, Row, Tag, Vehicle } from '../ui';

export type ScreenId = 'home' | 'savings' | 'trial' | 'offers' | 'switch' | 'pay' | 'charge' | 'plans' | 'own' | 'market';

export interface ScreenProps {
  v: DriverView;
  catalog: Catalog;
  busy: boolean;
  go: (s: ScreenId) => void;
  toast: (msg: string) => void;
  act: (fn: () => Promise<DriverView>, then?: ScreenId, toast?: string) => Promise<void>;
}

type Screen = { title: string; step: string; hint: string; render: (p: ScreenProps) => ReactElement };

const TRIAL_DAY = 9;

function NeedStep({ text, label, onClick }: { text: string; label: string; onClick: () => void }) {
  return (
    <Card tone="soft" className="space-y-3 text-center">
      <p className="text-grab-dark">{text}</p>
      <Button onClick={onClick}>{label}</Button>
    </Card>
  );
}

// ---------- 1. Home ----------
function Home({ v, go }: ScreenProps) {
  const d = v.driver;
  const status: Record<string, [string, ScreenId]> = {
    trial: [`Day ${TRIAL_DAY} of your ${v.vehicle.ev_model} trial`, 'trial'],
    offers: ['Your dealer offers are ready', 'offers'],
    switched: ['Offer accepted. Book your handover', 'switch'],
    paying: [`Paying ${money(v.payment?.daily ?? 0, true)} a day from earnings`, 'pay'],
    owner: ['You own your EV. See your next step', 'own'],
  };
  return (
    <>
      <Card>
        <div className="text-mut">Earnings today</div>
        <div className="text-3xl font-bold">{money(d.earn_day)} <span className="text-sm font-medium text-mut">· 11 trips</span></div>
      </Card>
      {d.stage === 'interested' ? (
        <Card tone="hero" className="space-y-2">
          <Tag tone="sun">NEW · EV360</Tag>
          <h3 className="text-[22px] font-bold leading-tight">Switch to EV. Try one free for 14 days.</h3>
          <p className="text-white/85">See what an EV would save you, using your own Grab trips.</p>
          <Button variant="white" onClick={() => go('savings')}>See my savings</Button>
        </Card>
      ) : (
        <Card tone="hero" className="space-y-2">
          <Tag tone="sun">EV360</Tag>
          <h3 className="text-xl font-bold leading-tight">{status[d.stage][0]}</h3>
          <Button variant="white" onClick={() => go(status[d.stage][1])}>Continue</Button>
        </Card>
      )}
      <Card>
        <div className="flex items-center justify-between"><b>Your vehicle</b><Tag>{d.type} · {d.stage === 'paying' || d.stage === 'owner' ? v.vehicle.ev_model : d.old_vehicle}</Tag></div>
        <div className="mt-1 text-sm text-mut">
          {d.stage === 'paying' || d.stage === 'owner' ? 'Electric' : `Petrol / LPG · ${d.old_year}`} · about {v.vehicle.km_day} km a day
        </div>
      </Card>
    </>
  );
}

// ---------- 2. Savings ----------
function Savings({ v, catalog, busy, go, act }: ScreenProps) {
  const s = v.savings;
  const canChange = v.driver.stage === 'interested';
  const cheapest = v.market.length ? Math.min(...v.market.map((l) => l.price)) : null;
  return (
    <>
      <div className="text-sm text-mut">Your vehicle type</div>
      <div className="grid grid-cols-3 gap-2">
        {catalog.vehicle_types.map((t) => (
          <button
            key={t.id}
            disabled={!canChange || busy}
            onClick={() => act(() => api.setType(t.id as VType))}
            className={cx('rounded-xl border px-2 py-2 text-sm font-semibold', t.id === v.driver.type ? 'border-grab bg-grab-light text-grab-dark' : 'border-line')}
          >
            {t.id}<br /><small className="font-normal">{t.label}</small>
          </button>
        ))}
      </div>
      <Card>
        <div className="text-mut">From your last 30 days of trips, you could save</div>
        <div className="text-3xl font-bold text-grab">{money(s.save_month)}<span className="text-base"> / month</span></div>
        <div className="mt-3 space-y-2 text-sm">
          <div className="grid grid-cols-[100px_1fr_48px] items-center gap-2"><span>Fuel + service</span><Meter pct={100} color="bg-alert" /><b className="text-right">{money(s.fuel_month)}</b></div>
          <div className="grid grid-cols-[100px_1fr_48px] items-center gap-2"><span>EV + service</span><Meter pct={(s.ev_month / s.fuel_month) * 100} /><b className="text-right">{money(s.ev_month)}</b></div>
        </div>
      </Card>
      <Card>
        <div className="flex items-center justify-between"><b>Suggested EV</b><Tag>{v.vehicle.ev_model}</Tag></div>
        <Row label="Range fits your day" value={<Tag>Yes</Tag>} />
        <Row label="Reference price" value={money(v.vehicle.ev_price)} />
      </Card>
      {cheapest !== null && (
        <Card className="flex items-center gap-3">
          <Vehicle type={v.driver.type} size={48} />
          <div className="flex-1"><b>Lower budget?</b><div className="text-sm text-mut">Certified used from {money(cheapest)}</div></div>
          <Button variant="ghost" className="w-auto" onClick={() => go('market')}>Browse</Button>
        </Card>
      )}
      {v.driver.stage === 'interested' ? (
        <Button disabled={busy} onClick={() => act(() => api.startTrial(), 'trial', 'Trial booked. Dealers will value your vehicle.')}>Join the free 2-week trial</Button>
      ) : (
        <Button variant="ghost" onClick={() => go('trial')}>Go to my trial</Button>
      )}
    </>
  );
}

// ---------- 3. Trial ----------
function Trial({ v, busy, go, act }: ScreenProps) {
  if (v.driver.stage === 'interested') {
    return <NeedStep text="Try an EV free for 14 days before you decide." label="Join the free 2-week trial" onClick={() => act(() => api.startTrial(), 'trial')} />;
  }
  const vt = v.vehicle;
  const saved = (v.savings.save_month * TRIAL_DAY) / 30;
  const got = v.offers.length;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>{vt.ev_model} trial</b><Tag tone="sun">Day {TRIAL_DAY} of 14</Tag></div>
        <div className="my-3"><Meter pct={(TRIAL_DAY / 14) * 100} color="bg-white" track="bg-white/30" /></div>
        <div className="text-white/85">You saved so far</div>
        <div className="text-3xl font-bold">{money(saved)}</div>
      </Card>
      <Card>
        <Row label="Fuel you’d have paid" value={money((vt.fuel_month * TRIAL_DAY) / 30)} />
        <Row label="Charging paid (KHQR)" value={money((vt.elec_month * TRIAL_DAY) / 30)} />
        <Row label="Trips · earnings" value={`98 · ${money(v.driver.earn_day * TRIAL_DAY)}`} />
      </Card>
      <Card>
        <div className="flex items-center justify-between">
          <b>Your {v.driver.old_vehicle} valuation</b>
          <Tag tone={got >= v.expected_offers ? 'green' : 'sun'}>{got} of {v.expected_offers} dealers</Tag>
        </div>
        <p className="mt-1 text-sm text-mut">
          {got >= v.expected_offers
            ? 'All dealers have sent an offer. Compare them side by side.'
            : `Dealers are inspecting your ${v.driver.old_year} ${v.driver.old_vehicle}. Offers arrive live.`}
        </p>
      </Card>
      <Button variant="ghost" onClick={() => go('charge')}>Find a charger</Button>
      <Button disabled={busy} onClick={() => go('offers')}>See my day-14 offers</Button>
    </>
  );
}

// ---------- 4. Offers ----------
function Offers({ v, busy, go, act }: ScreenProps) {
  if (v.driver.stage === 'interested') {
    return <NeedStep text="Offers come after the free trial." label="Join the free 2-week trial" onClick={() => act(() => api.startTrial(), 'trial')} />;
  }
  const waiting = Math.max(0, v.expected_offers - v.offers.length);
  const decided = !!v.accepted;
  return (
    <>
      <Card>
        <div className="flex items-center justify-between"><b>Affordability check</b><Tag>Passed</Tag></div>
        <Row label="Average daily earnings" value={money(v.driver.earn_day)} />
        <Row label="Existing loan repayments" value={`${money(v.driver.debt_day, true)}/day`} />
        <Row label="Max new installment (30% cap)" value={`${money(v.cap, true)}/day`} />
        <p className="mt-1 text-xs text-mut">Your Grab Work Record replaces a credit history.</p>
      </Card>
      {v.offers.map((o, i) => (
        <Card key={o.id} className={cx(o.status === 'accepted' && 'border-grab ring-1 ring-grab', o.status === 'declined' && 'opacity-50')}>
          <div className="flex items-center justify-between">
            <b>{o.dealer}</b>
            {o.status === 'accepted' ? <Tag>Accepted</Tag> : i === 0 && !decided ? <Tag tone="sun">Best value</Tag> : null}
          </div>
          <Row label={o.ev_model} value={money(o.price)} />
          <Row label={`Your ${v.driver.old_vehicle} trade-in`} value={<span className="text-grab">−{money(o.tradein_value)}</span>} />
          <Row label={`${o.months} months`} value={`${money(o.daily, true)}/day`} />
          {!decided && (o.affordable
            ? <Button className="mt-2" disabled={busy} onClick={() => act(() => api.acceptOffer(o.id), 'switch', `Offer from ${o.dealer} accepted`)}>Accept offer</Button>
            : <div className="mt-2"><Tag tone="red">Above your safe limit</Tag></div>)}
        </Card>
      ))}
      {waiting > 0 && !decided && (
        <Card className="flex items-center gap-3 border-dashed">
          <span className="h-3 w-3 animate-pulse rounded-full bg-sun" />
          <span className="text-sm text-mut">Waiting for {waiting} more dealer{waiting > 1 ? 's' : ''} to send an offer…</span>
        </Card>
      )}
      {decided && <Button onClick={() => go('switch')}>Book the handover</Button>}
    </>
  );
}

// ---------- 5. Switch ----------
function Switch({ v, busy, go, act }: ScreenProps) {
  const [slot, setSlot] = useState(v.driver.handover_slot ?? '');
  if (!v.accepted) return <NeedStep text="Pick a dealer offer first." label="See my offers" onClick={() => go('offers')} />;
  const done = v.driver.stage === 'paying' || v.driver.stage === 'owner';
  return (
    <>
      <Card>
        <div className="flex items-center justify-between"><b>{v.accepted.dealer}</b><Tag>Offer accepted</Tag></div>
        <div className="text-sm text-mut">{v.accepted.ev_model} · trade in your {v.driver.old_vehicle}</div>
      </Card>
      <div className="text-sm text-mut">Pick a handover time</div>
      <div className="grid grid-cols-3 gap-2">
        {['Thu 9:00', 'Thu 14:00', 'Fri 9:00'].map((s) => (
          <button key={s} disabled={done} onClick={() => setSlot(s)} className={cx('rounded-xl border py-2 text-sm font-semibold', slot === s ? 'border-grab bg-grab-light text-grab-dark' : 'border-line')}>{s}</button>
        ))}
      </div>
      <Card className="space-y-1.5 text-sm">
        <b className="text-base">At the handover</b>
        {['Old vehicle papers transferred, value used as down payment', 'EV registered with an EV plate', 'Insurance starts the same day', 'Grab vehicle profile updated automatically'].map((t) => (
          <div key={t} className="flex gap-2"><span className="text-grab">✓</span>{t}</div>
        ))}
      </Card>
      {done
        ? <Button onClick={() => go('pay')}>Go to My EV</Button>
        : <Button disabled={!slot || busy} onClick={() => act(() => api.handover(slot), 'pay', 'Handover booked. Welcome to EV360 Care!')}>Confirm handover</Button>}
    </>
  );
}

// ---------- 6. Pay & drive ----------
function Pay({ v, busy, go, act }: ScreenProps) {
  if (!v.payment || !['paying', 'owner'].includes(v.driver.stage)) {
    return <NeedStep text="Your daily payments start after the handover." label={v.accepted ? 'Book the handover' : 'See my offers'} onClick={() => go(v.accepted ? 'switch' : 'offers')} />;
  }
  const p = v.payment;
  const pct = (p.paid_days / p.total_days) * 100;
  const share = ((p.daily + 0.25) / v.driver.earn_day) * 100;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>{v.accepted?.ev_model}</b><Tag tone="sun">{v.driver.stage === 'owner' ? 'Paid off' : 'Paying'}</Tag></div>
        <div className="mt-2 text-white/85">Daily installment</div>
        <div className="text-3xl font-bold">{money(p.daily, true)}<span className="text-base font-medium"> / day</span></div>
        <div className="mt-3"><Meter pct={pct} color="bg-white" track="bg-white/30" /></div>
        <div className="mt-1 text-sm text-white/85">{p.paid_days} of {p.total_days} working days paid</div>
      </Card>
      <Card>
        <b>Today</b>
        <Row label="Earnings" value={money(v.driver.earn_day)} />
        <Row label="Installment (auto)" value={`−${money(p.daily, true)}`} />
        <Row label="EV360 Care fee" value="−$0.25" />
        <Row label="Share of earnings" value={<Tag tone={share <= 30 ? 'green' : 'red'}>{share.toFixed(0)}% · under 30% cap</Tag>} />
      </Card>
      {v.plan && (
        <Card className="flex items-center gap-3">
          <div className="flex-1"><b>{v.plan.name}</b><div className="text-sm text-mut">{v.plan.gets.slice(1, 3).join(' · ')}</div></div>
          <Button variant="ghost" className="w-auto" onClick={() => go('plans')}>Plans</Button>
        </Card>
      )}
      {v.driver.stage === 'paying' && (
        <Button variant="ghost" disabled={busy} onClick={() => act(() => api.payOff(), 'own', 'Two years later… paid off!')}>Demo: skip 2 years and pay it off</Button>
      )}
    </>
  );
}

// ---------- 7. Charge ----------
function Charge({ catalog, toast }: ScreenProps) {
  const [sel, setSel] = useState(catalog.stations[0]?.id);
  const st = catalog.stations.find((s) => s.id === sel);
  return (
    <>
      <div className="relative h-52 overflow-hidden rounded-2xl border border-line bg-[#eef3ef]" role="img" aria-label="Map of charging and swap stations in Phnom Penh">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 48 Q30 40 50 52 T100 46" stroke="#cfe0f5" strokeWidth="7" fill="none" />
          <path d="M20 0 L35 100 M0 20 L100 30 M60 0 L70 100 M0 78 L100 70" stroke="#fff" strokeWidth="2.2" fill="none" />
        </svg>
        <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#2a6fdb] shadow" title="You" />
        {catalog.stations.map((s) => (
          <button
            key={s.id}
            onClick={() => setSel(s.id)}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            aria-label={s.name}
            className={cx('absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow', s.kind === 'swap' ? 'bg-[#2a6fdb]' : 'bg-grab', sel === s.id && 'scale-125 ring-2 ring-ink', s.free === 0 && 'bg-mut')}
          >{s.kind === 'swap' ? 'S' : '⚡'}</button>
        ))}
      </div>
      {st && (
        <Card>
          <div className="flex items-center justify-between gap-2"><b>{st.name}</b><Tag tone={st.kind === 'swap' ? 'blue' : 'green'}>{st.kind === 'swap' ? 'Battery swap' : 'Charger'}</Tag></div>
          <Row label={st.area} value={st.price} />
          <Row label="Free now" value={<Tag tone={st.free ? 'green' : 'red'}>{st.free} of {st.total}</Tag>} />
          <Button className="mt-2" disabled={!st.free} onClick={() => toast(`Paid with KHQR at ${st.name}`)}>{st.free ? 'Reserve and pay with KHQR' : 'Full right now'}</Button>
        </Card>
      )}
      <div className="space-y-1.5">
        {catalog.stations.filter((s) => s.id !== sel).map((s) => (
          <button key={s.id} onClick={() => setSel(s.id)} className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2 text-left text-sm">
            <span>{s.name}<small className="block text-mut">{s.area} · {s.price}</small></span>
            <Tag tone={s.free ? 'green' : 'red'}>{s.free} free</Tag>
          </button>
        ))}
      </div>
    </>
  );
}

// ---------- 8. Plans ----------
function Plans({ v, catalog, busy, act }: ScreenProps) {
  return (
    <>
      <p className="text-sm text-mut">One plan for each part of the EV lifecycle. Drivers pay little; dealers and partners pay when something happens.</p>
      {catalog.plans.map((p) => {
        const mine = v.plan?.id === p.id;
        return (
          <Card key={p.id} className={cx(mine && 'border-grab ring-1 ring-grab')}>
            <div className="flex items-center justify-between"><b className="text-lg">{p.name}</b>{mine ? <Tag>Your plan</Tag> : <Tag tone="grey">{p.steps.split(' · ')[0]}</Tag>}</div>
            <div className="text-sm text-mut">{p.audience}</div>
            <ul className="my-2 space-y-1 text-sm">
              {p.gets.map((g) => <li key={g} className="flex gap-2"><span className="text-grab">✓</span>{g}</li>)}
            </ul>
            <Row label="You pay" value={p.driver_pays} />
            <div className="mt-2 rounded-lg bg-paper px-3 py-2 text-xs"><b>Example:</b> {p.example}</div>
            {!mine && p.id !== 'fleet' && (
              <Button variant="ghost" className="mt-2" disabled={busy} onClick={() => act(() => api.setPlan(p.id), undefined, `Switched to ${p.name}`)}>Choose {p.name}</Button>
            )}
          </Card>
        );
      })}
    </>
  );
}

// ---------- 9. Own it, resell, upgrade ----------
function Own({ v, busy, go, act }: ScreenProps) {
  if (v.driver.stage !== 'owner') {
    return v.driver.stage === 'paying'
      ? <NeedStep text="This unlocks when the loan is paid off." label="Demo: skip 2 years and pay it off" onClick={() => act(() => api.payOff(), 'own')} />
      : <NeedStep text="This unlocks after you switch and pay off your EV." label="Start from savings" onClick={() => go('savings')} />;
  }
  const l = v.my_listing;
  return (
    <>
      <Card tone="hero">
        <div className="flex items-center justify-between"><b>Battery health certificate</b><Tag tone="sun">Verified by Grab</Tag></div>
        <div className="mt-2 text-4xl font-bold">{v.driver.battery_health}%</div>
        <div className="text-sm text-white/85">{v.accepted?.ev_model} · from 2 years of real trip and charging data</div>
      </Card>
      <Card>
        <b>Upgrade offer</b>
        <p className="text-sm text-mut">Trade up to the newest {v.vehicle.ev_model}. Your current EV becomes the down payment again.</p>
      </Card>
      {!l ? (
        <Button disabled={busy} onClick={() => act(() => api.resell(), undefined, 'Listed through your dealer. Waiting for Grab’s battery check.')}>Sell my EV through {v.accepted?.dealer}</Button>
      ) : (
        <Card>
          <div className="flex items-center justify-between"><b>Your listing</b>
            <Tag tone={l.status === 'pending' ? 'sun' : l.status === 'rejected' ? 'red' : 'green'}>
              {l.status === 'pending' ? 'Waiting for Grab check' : l.status === 'certified' ? 'Live in marketplace' : l.status}
            </Tag>
          </div>
          <Row label={`${l.year} ${l.model}`} value={money(l.price)} />
          <Row label="Battery" value={<Battery pct={l.battery} />} />
          <p className="mt-1 text-xs text-mut">The next driver buys it with daily payments and starts at step 1. The loop closes.</p>
        </Card>
      )}
      <Card tone="soft" className="flex items-center gap-3">
        <div className="flex-1"><b>Refer a friend</b><div className="text-sm text-grab-dark">Earn $20 when they switch</div></div>
        <Tag>Share</Tag>
      </Card>
    </>
  );
}

// ---------- 10. Used EV marketplace ----------
function Market({ v, busy, act }: ScreenProps) {
  return (
    <>
      <p className="text-sm text-mut">Certified second-hand {v.vehicle.label.toLowerCase()}s from dealers. Every battery is checked by Grab against trip data.</p>
      {v.market.length === 0 && <Card className="text-center text-mut">No certified listings yet.</Card>}
      {v.market.map((l) => {
        const mine = l.reserved_by === v.driver.id;
        const save = Math.round((1 - l.price / v.vehicle.ev_price) * 100);
        return (
          <Card key={l.id} className={cx(mine && 'border-grab ring-1 ring-grab')}>
            <div className="flex items-start gap-3">
              <Vehicle type={l.type} />
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2"><b>{l.year} {l.model}</b><Tag>Certified</Tag></div>
                <div className="text-sm text-mut">{l.dealer} · {l.km.toLocaleString()} km</div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <Battery pct={l.battery} />
              <span className="text-right"><b className="text-lg">{money(l.price)}</b><small className="block text-xs text-mut">{save}% below new</small></span>
            </div>
            <Row label={`From, over ${l.months} months (10% down)`} value={`${money(l.daily, true)}/day`} />
            {mine
              ? <div className="mt-2"><Tag tone="sun">Test ride booked</Tag></div>
              : <Button className="mt-2" variant="ghost" disabled={busy} onClick={() => act(() => api.reserve(l.id), undefined, `Test ride booked at ${l.dealer}`)}>Book a test ride</Button>}
          </Card>
        );
      })}
    </>
  );
}

export const SCREENS: Record<ScreenId, Screen> = {
  home: { title: 'Today', step: 'Interest & savings check', hint: 'Pop-up in Grab Driver', render: Home },
  savings: { title: 'My EV savings', step: 'Savings from my trips', hint: 'Fuel vs electricity', render: Savings },
  trial: { title: 'Free trial', step: 'Free 2-week trial', hint: 'Dealers value the old vehicle', render: Trial },
  offers: { title: 'Day 14 · Your offers', step: 'Plan & offer, day 14', hint: '30% check, live dealer offers', render: Offers },
  switch: { title: 'Switch & register', step: 'Switch & register', hint: 'Book the handover', render: Switch },
  pay: { title: 'My EV', step: 'Pay & drive', hint: 'Daily installment from earnings', render: Pay },
  charge: { title: 'Charge', step: 'Charge', hint: 'Map, KHQR payment', render: Charge },
  plans: { title: 'Service plans', step: 'Care & service plans', hint: 'Start, Care, Next, Fleet', render: Plans },
  own: { title: 'Own it', step: 'Own, resell, upgrade', hint: 'Battery certificate, resale', render: Own },
  market: { title: 'Used EVs', step: 'Used EV marketplace', hint: 'Certified second-hand EVs', render: Market },
};
