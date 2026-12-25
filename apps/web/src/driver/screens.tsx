import { useState } from 'react';
import { api, dateTime, money, type DriverView } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Meter, Row, Tag, VehiclePhoto } from '../ui';

export interface ScreenProps {
  v: DriverView;
  busy: boolean;
  act: (fn: () => Promise<DriverView>) => Promise<void>;
}

/** What an EV could save, and the button that asks dealers for offers. */
export function Savings({ v, busy, act }: ScreenProps) {
  const t = useT();
  const s = v.savings;
  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-center justify-between"><b>{t('Your vehicle')}</b><Tag>{v.driver.old_year} {v.driver.old_vehicle}</Tag></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-paper p-3">
            <div className="text-sm font-semibold text-mut">{t('Petrol')}</div>
            <div className="text-xl font-bold">{money(s.fuel_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
          </div>
          <div className="rounded-xl bg-brand-light p-3">
            <div className="text-sm font-semibold text-brand-dark">{t('EV')}</div>
            <div className="text-xl font-bold">{money(s.ev_month)}<span className="text-sm font-medium text-mut">{t('/month')}</span></div>
          </div>
        </div>
        <div className="text-center text-3xl font-bold text-brand-dark">+{money(s.save_month)}{t('/month')} <span className="text-lg">{t('saved')}</span></div>
        <Meter pct={(s.ev_month / s.fuel_month) * 100} />
        <p className="text-xs text-mut">{t('This is an estimate based on typical costs for your vehicle type.')}</p>
      </Card>
      {v.driver.stage === 'new' && (
        <>
          <p className="px-1 text-sm text-mut">{t('Dealers will value your old vehicle and send you offers. You choose. It is free to ask.')}</p>
          <Button disabled={busy} onClick={() => act(() => api.requestOffers(v.driver.id))}>{t('Ask dealers for offers')}</Button>
        </>
      )}
    </>
  );
}

export function Offers({ v, busy, act }: ScreenProps) {
  const t = useT();
  return (
    <>
      <Card>
        <b>{t('Affordability check')}</b>
        <Row label={t('Average daily earnings')} value={money(v.driver.earn_day)} />
        <Row label={t('Existing loan repayments')} value={`${money(v.driver.debt_day, true)}${t('/day')}`} />
        <Row label={t('Max new installment (30% cap)')} value={`${money(v.cap, true)}${t('/day')}`} />
      </Card>
      {v.offers.length === 0 && <Card className="text-center text-mut">{t('Waiting for dealers. Their offers will appear here.')}</Card>}
      {v.offers.map((o, i) => (
        <Card key={o.id} className={cx('space-y-2', o.status === 'accepted' && 'border-brand ring-1 ring-brand', o.status === 'declined' && 'opacity-50')}>
          <VehiclePhoto type={o.type} label={o.ev_model} />
          <div className="flex items-start justify-between gap-2">
            <div>
              <b className="text-lg">{o.dealer}</b>
              <div className="text-sm text-mut">{o.ev_model} · {t('{n} months', { n: o.months })}</div>
            </div>
            {o.status === 'accepted' ? <Tag>{t('Accepted')}</Tag> : !v.accepted && i === 0 && o.affordable ? <Tag tone="sun">{t('Lowest daily cost')}</Tag> : null}
          </div>
          <Row label={t('Price')} value={money(o.price)} />
          <Row label={t('Your {vehicle} trade-in', { vehicle: v.driver.old_vehicle })} value={`−${money(o.tradein_value)}`} />
          <div className={cx('rounded-xl px-3 py-2', o.affordable ? 'bg-brand-light' : 'bg-[#fde8e2]')}>
            <div className="text-xl font-bold">{money(o.daily, true)}{t('/day')}</div>
            <div className={cx('text-sm', o.affordable ? 'text-brand-dark' : 'text-alert')}>
              {t(o.affordable ? 'under your 30% cap ({cap}/day)' : 'above your 30% cap ({cap}/day)', { cap: money(v.cap, true) })}
            </div>
            <div className="text-xs text-mut">{t('Working days only, before interest')}</div>
          </div>
          {!v.accepted && o.affordable && <Button disabled={busy} onClick={() => act(() => api.acceptOffer(v.driver.id, o.id))}>{t('Accept offer')}</Button>}
        </Card>
      ))}
    </>
  );
}

export function Handover({ v, busy, act }: ScreenProps) {
  const t = useT();
  const [at, setAt] = useState('');
  const { handover_at } = v.driver;
  if (!v.accepted) return null;
  return (
    <>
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
    </>
  );
}
