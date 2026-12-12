import { useEffect, useRef, useState } from 'react';
import { api, type Station } from '../api';
import { useT } from '../i18n';
import { Button, Card, Coin, cx, Row, Tag } from '../ui';
import type { ScreenProps } from './screens';

const usd = (n: number) => `$${n.toFixed(2)}`;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** What one top-up costs at a station: the station's own price, the Grab partner discount, and what the driver pays. */
function quote(st: Station, kwh: number) {
  const units = st.unit === 'swap' ? 1 : kwh;
  const full = round2(units * (st.unit_price ?? 0));
  const saved = round2(full * (st.grab_discount ?? 0));
  return { units, full, saved, pay: round2(full - saved) };
}

/** A sample KHQR-style code (drawn, not scannable) so the pay step looks like the real thing. */
function SampleQr({ seed }: { seed: string }) {
  const n = 25;
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) >>> 16) & 1;
  const finder = (x: number, y: number) => x < 8 && y < 8 || x >= n - 8 && y < 8 || x < 8 && y >= n - 8;
  const cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd()) cells.push(`M${x} ${y}h1v1h-1z`);
  const eye = (x: number, y: number) => (
    <g key={`${x}${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#111" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#111" />
    </g>
  );
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} className="h-32 w-32" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="-1" y="-1" width={n + 2} height={n + 2} fill="#fff" />
      <path d={cells.join('')} fill="#111" />
      {eye(0, 0)}{eye(n - 7, 0)}{eye(0, n - 7)}
    </svg>
  );
}

type Phase = 'idle' | 'charging' | 'pay' | 'paid';

export default function Charge({ v, catalog, busy, act }: ScreenProps) {
  const t = useT();
  const [sel, setSel] = useState(catalog.stations[0]?.id);
  const [phase, setPhase] = useState<Phase>('idle');
  const [pct, setPct] = useState(20);
  const st = catalog.stations.find((s) => s.id === sel);
  const payRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Bring the price comparison into view inside the phone screen only (not the page).
    const el = payRef.current;
    const box = el?.closest('.scroll-thin');
    if (phase === 'pay' && el && box) box.scrollTo({ top: el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 8, behavior: 'smooth' });
  }, [phase]);
  const kwh = catalog.charge_kwh?.[v.driver.type] ?? 5;

  useEffect(() => {
    if (phase !== 'charging') return;
    const timer = window.setInterval(() => setPct((p) => {
      if (p >= 90) { window.clearInterval(timer); setPhase('pay'); return 90; }
      return p + 5;
    }), 160);
    return () => window.clearInterval(timer);
  }, [phase]);

  const pick = (id: string) => { setSel(id); setPhase('idle'); setPct(20); };
  const q = st ? quote(st, kwh) : null;
  const partner = (st?.grab_discount ?? 0) > 0;
  const pctOff = Math.round((st?.grab_discount ?? 0) * 100);
  // For a station that is not a partner: the cheapest Grab partner of the same kind, to compare against.
  const alt = st && !partner
    ? catalog.stations.filter((s) => s.kind === st.kind && (s.grab_discount ?? 0) > 0 && s.free > 0).map((s) => ({ s, q: quote(s, kwh) })).sort((a, b) => a.q.pay - b.q.pay)[0]
    : undefined;
  const qty = st?.unit === 'swap' ? t('1 battery swap') : t('{kwh} kWh', { kwh: kwh.toFixed(1) });

  return (
    <>
      <div className="relative h-52 overflow-hidden rounded-xl border border-line bg-[#eef3ef]" role="img" aria-label={t('Map of charging and swap stations in Phnom Penh')}>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 48 Q30 40 50 52 T100 46" stroke="#cfe0f5" strokeWidth="7" fill="none" />
          <path d="M20 0 L35 100 M0 20 L100 30 M60 0 L70 100 M0 78 L100 70" stroke="#fff" strokeWidth="2.2" fill="none" />
        </svg>
        <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#2a6fdb] shadow" title={t('You')} />
        {catalog.stations.map((s) => (
          <button
            key={s.id}
            onClick={() => pick(s.id)}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            aria-label={s.name}
            className={cx('absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-xs font-bold text-white shadow', s.kind === 'swap' ? 'bg-[#2a6fdb]' : 'bg-grab', sel === s.id && 'scale-125 ring-2 ring-ink', s.free === 0 && 'bg-mut')}
          >{catalog.stations.indexOf(s) + 1}</button>
        ))}
      </div>
      <div className="flex gap-3 text-xs text-mut"><span><b className="text-grab">{t('Green')}</b> {t('charger')}</span><span><b className="text-[#2a6fdb]">{t('Blue')}</b> {t('battery swap')}</span><span><b>{t('Grey')}</b> {t('full')}</span></div>

      {st && q && (
        <Card>
          <div className="flex items-center justify-between gap-2"><b>{catalog.stations.indexOf(st) + 1}. {st.name}</b><Tag tone={st.kind === 'swap' ? 'blue' : 'green'}>{st.kind === 'swap' ? t('Battery swap') : t('Charger')}</Tag></div>
          <Row label={st.area} value={st.price} />
          <Row label={t('Grab driver price')} value={partner ? <Tag>{t('Grab partner · {pct}% off', { pct: pctOff })}</Tag> : <Tag tone="grey">{t('Not a partner · full price')}</Tag>} />

          {phase === 'idle' && (
            <>
              <Row label={t('Free now')} value={<Tag tone={st.free ? 'green' : 'red'}>{t('{free} of {total}', { free: st.free, total: st.total })}</Tag>} />
              <Button className="mt-2" disabled={!st.free} onClick={() => { setPct(20); setPhase('charging'); }}>
                {!st.free ? t('Full right now') : st.kind === 'swap' ? t('Swap battery') : t('Start charging')}
              </Button>
            </>
          )}

          {phase === 'charging' && (
            <div className="mt-2" role="status">
              <div className="flex justify-between text-sm"><span>{st.kind === 'swap' ? t('Swapping battery…') : t('Charging…')}</span><b>{pct}%</b></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper"><div className="h-full rounded-full bg-grab transition-all" style={{ width: `${pct}%` }} /></div>
            </div>
          )}

          {phase === 'pay' && (
            <div ref={payRef} className="mt-2 space-y-2">
              <div className="rounded-lg border border-line px-3 py-2 text-sm">
                <div className="mb-1 font-semibold">{t('Done · {qty}', { qty })}</div>
                <Row label={st.unit === 'swap' ? t('Station price') : t('Station price · {qty} × {price}', { qty, price: usd(st.unit_price ?? 0) })} value={usd(q.full)} />
                {partner
                  ? <Row label={t('Grab driver discount ({pct}%)', { pct: pctOff })} value={<span className="text-grab-dark">−{usd(q.saved)}</span>} />
                  : <Row label={t('Grab driver discount')} value={<span className="text-mut">{t('none')}</span>} />}
                <div className="mt-1 flex items-center justify-between border-t border-line pt-1.5"><b>{t('You pay')}</b><b className="text-lg">{usd(q.pay)}</b></div>
              </div>
              {partner ? (
                <p className="rounded-lg bg-grab-light px-3 py-2 text-sm text-grab-dark">{t('You save {amount} because this station is a Grab partner.', { amount: usd(q.saved) })}</p>
              ) : (
                <p className="rounded-lg bg-sun-light px-3 py-2 text-sm text-sun-dark">
                  {t('This station is not a Grab partner, so you pay the full {amount}.', { amount: usd(q.full) })}
                  {alt && <> {t('At {name} you would pay {pay} (save {saved}).', { name: alt.s.name, pay: usd(alt.q.pay), saved: usd(Math.max(0, round2(q.pay - alt.q.pay))) })}</>}
                </p>
              )}
              <div className="flex items-center gap-3 rounded-lg border border-line p-2">
                <SampleQr seed={`${st.id}${q.pay}`} />
                <div className="text-sm">
                  <b className="block">KHQR</b>
                  <span className="block">{t('Scan to pay {amount}', { amount: usd(q.pay) })}</span>
                  <span className="block text-xs text-mut">{t('Pay to {name}', { name: st.name })}</span>
                  <span className="mt-1 block text-[11px] text-mut">{t('Sample code for the demo')}</span>
                </div>
              </div>
              <Button disabled={busy} onClick={() => act(() => api.payCharge(st.id), undefined, partner ? t('Paid {amount} · +{n} GrabCoins', { amount: usd(q.pay), n: v.coins.rules.charge }) : t('Paid {amount} with KHQR at {name}', { amount: usd(q.pay), name: st.name })).then(() => setPhase('paid'))}>
                {t('I have paid {amount}', { amount: usd(q.pay) })}
              </Button>
            </div>
          )}

          {phase === 'paid' && (
            <div className="mt-2 space-y-2">
              <div className="rounded-lg bg-grab-light px-3 py-2 text-sm text-grab-dark">
                <b className="block">{t('Paid {amount} with KHQR', { amount: usd(q.pay) })}</b>
                {partner ? t('Grab partner discount saved you {amount}.', { amount: usd(q.saved) }) : t('Full price, no Grab discount at this station.')}
                {partner && <span className="mt-1 flex items-center gap-1.5 font-semibold text-sun-dark"><Coin size={18} />{t('+{n} GrabCoins for charging at a Grab partner', { n: v.coins.rules.charge })}</span>}
              </div>
              <Button variant="ghost" onClick={() => { setPhase('idle'); setPct(20); }}>{t('Done')}</Button>
            </div>
          )}
        </Card>
      )}

      <div className="space-y-1.5">
        {catalog.stations.filter((s) => s.id !== sel).map((s) => (
          <button key={s.id} onClick={() => pick(s.id)} className="flex w-full items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-left text-sm">
            <span>{catalog.stations.indexOf(s) + 1}. {s.name}<small className="block text-mut">{s.area} · {s.price}{(s.grab_discount ?? 0) > 0 && <b className="text-grab-dark"> · {t('Grab −{pct}%', { pct: Math.round((s.grab_discount ?? 0) * 100) })}</b>}</small></span>
            <Tag tone={s.free ? 'green' : 'red'}>{t('{n} free', { n: s.free })}</Tag>
          </button>
        ))}
      </div>
    </>
  );
}
