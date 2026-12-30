import { useState } from 'react';
import { api, dateTime, money } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Row, Tag, VehiclePhoto } from '../ui';
import { DECLINED, localTime, Screen, Title, type ScreenProps } from './screens';

/** After accepting: book a day, let the dealer check the old vehicle, then agree to the final numbers or stop with this dealer. */
export function VehicleCheck({ v, busy, act }: ScreenProps) {
  const t = useT();
  const [at, setAt] = useState(() => localTime(1, 9));
  const [change, setChange] = useState(false);
  const [sure, setSure] = useState(false);
  const { check: c, accepted: o, driver: d } = v;
  if (!o) return null;
  const final = c?.final;

  const stop = sure ? (
    <div className="space-y-2 rounded-2xl border border-line p-4">
      <p>{t('This ends the deal with {dealer}. You can then choose another offer, or ask again.', { dealer: o.dealer })}</p>
      <Button variant="danger" disabled={busy} onClick={() => act(() => api.leaveDealer())}>{t('Yes, stop with this dealer')}</Button>
      <button className="min-h-11 w-full font-semibold text-mut" onClick={() => setSure(false)}>{t('Go back')}</button>
    </div>
  ) : (
    <button className="min-h-11 w-full font-semibold text-mut underline" onClick={() => setSure(true)}>{t(final ? 'No, choose another dealer' : 'Stop with this dealer')}</button>
  );

  if (c && final) {
    const keep = c.result === 'keep';
    return (
      <Screen actions={final.affordable && !sure ? <Button disabled={busy} onClick={() => act(() => api.agreeCheck(c.decided_at!))}>{busy ? t('Sending…') : t('Agree and pick a handover time')}</Button> : undefined}>
        <Title>{t(keep ? 'You keep your vehicle' : 'Your final trade-in value')}</Title>
        <div className="rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between gap-2"><b className="font-semibold">{o.dealer}</b><Tag tone={keep ? 'sun' : 'green'}>{t(keep ? 'No trade-in' : 'Trade-in confirmed')}</Tag></div>
          {keep && <p className="mt-1">{t(DECLINED[c.reason!])}</p>}
          {c.note && <p className="text-sm text-mut">“{c.note}”</p>}
          {keep && <p className="mt-2 text-sm text-mut">{t('You can still buy the EV without a trade-in.')}</p>}
        </div>
        <div className="rounded-2xl border border-line p-4">
          <div className="flex justify-between gap-3 border-b border-line pb-2 text-sm text-mut"><span /><span className="w-20 text-right">{t('Estimate')}</span><b className="w-20 text-right text-ink">{t('Final')}</b></div>
          {([
            ['Price', money(o.price), money(final.price)],
            ['Trade-in value', money(o.tradein_value), money(final.tradein_value)],
            ...(o.vehicle_loan > 0 ? [['Loan paid off', money(o.vehicle_loan), money(final.vehicle_loan)] as const] : []),
            ['Cash at the start', money(o.cash_down), money(final.cash_down)],
            ['Left to pay', money(o.balance), money(final.balance)],
            ['Months', o.months, final.months],
            ['Each month', money(o.monthly, true), money(final.monthly, true)],
          ] as const).map(([label, was, is]) => (
            <div key={label} className="flex items-center justify-between gap-3 py-1.5">
              <span className="flex-1 text-mut">{t(label)}</span>
              <span className="w-20 text-right text-mut tabular-nums">{was}</span>
              <b className={cx('w-20 text-right tabular-nums', was !== is && 'text-sun-dark')}>{is}</b>
            </div>
          ))}
        </div>
        <div className={cx('rounded-xl p-4', final.affordable ? 'bg-brand-light' : 'bg-[#fde8e2]')}>
          <div className="text-2xl font-bold">{money(final.monthly, true)}{t('/month')} <span className="text-sm font-medium text-mut">{money(final.daily, true)}{t('/day')}</span></div>
          <div className={cx('text-sm', final.affordable ? 'text-brand-dark' : 'text-alert')}>
            {t(final.affordable ? 'Within your {pct}% safe limit ({cap}/day)' : 'Above your {pct}% safe limit ({cap}/day)', { pct: o.share_pct, cap: money(o.cap, true) })}
          </div>
          {!final.affordable && <p className="mt-1 text-sm text-alert">{t('You cannot agree to this payment. Ask the dealer for a lower price or more months, or choose another dealer.')}</p>}
        </div>
        {stop}
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>{t(c?.ok ? 'Bring your vehicle to the dealer' : 'Book your vehicle check')}</Title>
      <VehiclePhoto type={d.type} ev={false} label={d.old_vehicle} />
      <p>{t('{dealer} looks at your {vehicle} and then confirms the trade-in, or tells you why you keep it. You decide after that.', { dealer: o.dealer, vehicle: d.old_vehicle })}</p>
      <Card>
        <Row label={t('Estimated trade-in value')} value={money(o.tradein_value)} />
        <Row label={o.ev_model} value={`${money(o.monthly, true)}${t('/month')}`} />
      </Card>
      {c && !change ? (
        <Card tone="soft" className="space-y-1 text-center">
          <div className="text-sm text-brand-dark">{t(c.ok ? 'Vehicle check confirmed' : 'Your proposed time')}</div>
          <div className="text-xl font-bold">{dateTime(c.at)}</div>
          <div className="text-sm text-mut">{t(c.ok ? 'Bring your vehicle, its papers and your ID.' : 'Waiting for the dealer to confirm.')}</div>
          {!c.ok && <button className="min-h-11 px-3 text-sm font-semibold text-brand-dark underline" onClick={() => setChange(true)}>{t('Pick another time')}</button>}
        </Card>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => api.bookCheck(new Date(at).toISOString())); setChange(false); }}>
          <label className="block text-sm font-semibold">{t('When can you bring your vehicle?')}
            <input type="datetime-local" required min={localTime()} value={at} onChange={(e) => setAt(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-base font-normal" />
          </label>
          <Button disabled={!at || busy}>{busy ? t('Sending…') : t('Send to the dealer')}</Button>
        </form>
      )}
      {stop}
    </Screen>
  );
}
