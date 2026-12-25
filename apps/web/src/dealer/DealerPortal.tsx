import { useState } from 'react';
import { actingAs, api, dateTime, money, type DealerRequest, type DealerView } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { Button, Card, ErrorNote, Tag, VehiclePhoto } from '../ui';

const WORK_DAYS = 26; // same as WORK_DAYS_PER_MONTH in apps/api/src/rules.ts; the API has the final say
const field = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-brand focus:ring-1 focus:ring-brand';

function OfferForm({ r, view, onDone }: { r: DealerRequest; view: DealerView; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  const vt = view.vehicle_types.find((x) => x.id === r.type);
  const [price, setPrice] = useState(String(r.my_offer?.price ?? ''));
  const [tradein, setTradein] = useState(String(r.my_offer?.tradein_value ?? ''));
  const [months, setMonths] = useState(String(r.my_offer?.months ?? 24));
  const ready = price !== '' && tradein !== '' && Number(months) >= 6;
  const daily = (Number(price) - Number(tradein)) / (Number(months) * WORK_DAYS);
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
        <label>{t('{model} price ($)', { model: vt?.ev_model ?? '' })}<input className={field} type="number" required min={500} max={100000} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>{t('Months')}<input className={field} type="number" required min={6} max={72} value={months} onChange={(e) => setMonths(e.target.value)} /></label>
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{t('Driver pays')} <b>{money(daily, true)}{t('/day')}</b></span>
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
  const won = r.my_offer?.status === 'accepted';
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <VehiclePhoto type={r.type} ev={false} className="h-16 w-24 shrink-0" size={80} />
        <div className="flex-1">
          <b>{r.year} {r.vehicle}</b>
          <div className="text-sm text-mut">{t('Safe limit {cap}/day', { cap: money(r.cap, true) })} · {dateTime(r.created_at)}</div>
          {won && <div className="text-sm"><b>{r.driver}</b>{r.handover_at && ` · ${t('Handover')}: ${dateTime(r.handover_at)}`}</div>}
        </div>
        {won ? <Tag>{t('Won · driver accepted')}</Tag>
          : r.status === 'closed' ? <Tag tone="grey">{t('Closed')}</Tag>
          : r.my_offer ? <Tag tone="blue">{t('Offer sent')}</Tag>
          : <Tag tone="sun">{t('New')}</Tag>}
      </div>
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
