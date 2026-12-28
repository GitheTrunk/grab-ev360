import { useState } from 'react';
import { actingAs, api, dateTime, money, previewDaily, type DealerRequest, type DealerView } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { Button, Card, ErrorNote, Tag, VehiclePhoto } from '../ui';

const field = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-brand focus:ring-1 focus:ring-brand';

function OfferForm({ r, view, onDone }: { r: DealerRequest; view: DealerView; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  const [price, setPrice] = useState(String(r.my_offer?.price ?? r.ev?.price ?? ''));
  const [tradein, setTradein] = useState(String(r.my_offer?.tradein_value ?? ''));
  const [picked, setMonths] = useState(r.my_offer ? String(r.my_offer.months) : null);
  // Until the dealer picks a term: the shortest one within the driver's limit.
  const months = picked ?? String(r.terms.find((m) => previewDaily(Number(price), Number(tradein), m, r) <= r.cap) ?? r.terms[r.terms.length - 1]);
  const ready = price !== '' && tradein !== '';
  const daily = previewDaily(Number(price), Number(tradein), Number(months), r);
  const ok = daily <= r.cap;

  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = await act.run(() => api.sendOffer(view.dealer.id, { requestId: r.id, price: Number(price), tradeinValue: Number(tradein), months: Number(months) }));
        if (next) onDone(next);
      }}
    >
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        <label>{t('Trade-in value ($)')}<input className={field} type="number" required min={0} max={price || undefined} value={tradein} onChange={(e) => setTradein(e.target.value)} /></label>
        <label>{t('{model} price ($)', { model: r.ev?.model ?? '' })}<input className={field} type="number" required min={500} max={100000} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>{t('Months')}<select className={field} value={months} onChange={(e) => setMonths(e.target.value)}>{r.terms.map((m) => <option key={m}>{m}</option>)}</select></label>
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{t('Driver pays')} <b>{money(daily, true)}{t('/day')}</b> · {t('{fee}% yearly fee', { fee: r.fee_pct })}</span>
          <Tag tone={ok ? 'green' : 'red'}>{t(ok ? 'Under the driver’s limit ({cap}/day)' : 'Above the driver’s limit ({cap}/day)', { cap: money(r.cap, true) })}</Tag>
        </div>
      )}
      <ErrorNote error={act.error && t(act.error)} />
      <Button disabled={act.busy || !ready || !ok}>{t(r.my_offer ? 'Update offer' : 'Send offer')}</Button>
    </form>
  );
}

function RequestCard({ r, view, onDone }: { r: DealerRequest; view: DealerView; onDone: (v: DealerView) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const act = useAction();
  const won = r.my_offer?.status === 'accepted';
  const run = async (fn: () => Promise<DealerView>) => { const next = await act.run(fn); if (next) onDone(next); };
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <VehiclePhoto type={r.old_type} ev={false} className="h-16 w-24 shrink-0" />
        <div className="flex-1">
          <b>{r.year} {r.vehicle}</b>
          {r.ev && <div className="text-sm">{t('Wants: {model}', { model: r.ev.model })} · {t('{n} in stock', { n: r.ev.stock })}</div>}
          <div className="text-sm text-mut">{t('Safe limit {cap}/day', { cap: money(r.cap, true) })} · {dateTime(r.created_at)}</div>
          {won && <div className="text-sm"><b>{r.driver}</b>{r.handover_at && ` · ${t('Handover')}: ${dateTime(r.handover_at)}`}</div>}
        </div>
        {won ? <Tag>{t(r.stage === 'completed' ? 'Completed' : 'Won · driver accepted')}</Tag>
          : r.status === 'closed' ? <Tag tone="grey">{t('Closed')}</Tag>
          : r.my_offer ? <Tag tone="blue">{t('Offer sent')}</Tag>
          : <Tag tone="sun">{t('New')}</Tag>}
      </div>
      {won && r.stage === 'accepted' && <p className="mt-2 text-sm text-mut">{t('Waiting for the driver to propose a handover time.')}</p>}
      {won && r.stage === 'handover' && r.handover_at && (r.handover_ok
        ? <Button className="mt-3" disabled={act.busy} onClick={() => run(() => api.completeHandover(view.dealer.id, r.id))}>{t('EV handed over and old vehicle received')}</Button>
        : <Button className="mt-3" disabled={act.busy} onClick={() => run(() => api.confirmHandover(view.dealer.id, r.id, r.handover_at!))}>{t('Confirm this time')}</Button>)}
      <ErrorNote error={act.error && t(act.error)} />
      {r.status === 'open' && (open
        ? <OfferForm r={r} view={view} onDone={(next) => { onDone(next); setOpen(false); }} />
        : <Button variant="ghost" className="mt-3" onClick={() => setOpen(true)}>{t(r.my_offer ? 'Change offer' : 'Make an offer')}</Button>)}
    </Card>
  );
}

export default function DealerPortal() {
  const t = useT();
  const [id] = useState(() => actingAs('dlr_test_a'));
  const live = useLive(() => api.dealer(id), [id]);
  const v = live.data;
  if (!v) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold">{v.dealer.name}</h1>
        <div className="text-sm text-mut">{v.dealer.area} · {t('sells {types}', { types: v.dealer.types.join(', ') })}</div>
      </div>
      <ErrorNote error={live.error && t(live.error)} />
      <h2 className="font-bold">{t('Requests from drivers')}</h2>
      {v.requests.length === 0 && <Card className="text-mut">{t('No requests yet.')}</Card>}
      {v.requests.map((r) => <RequestCard key={r.id} r={r} view={v} onDone={live.setData} />)}
    </div>
  );
}
