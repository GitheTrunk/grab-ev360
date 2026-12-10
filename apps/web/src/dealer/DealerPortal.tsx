import { useState } from 'react';
import { api, ago, DEFAULT_DEALER_ID, money, type BookingStatus, type DealerView, type VType } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { STATUS_LABEL, STATUS_TONE } from '../driver/service';
import { Battery, Button, Card, cx, ErrorNote, Tag, VehiclePhoto } from '../ui';

const WORK_DAYS = 26;
const field = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-grab focus:ring-1 focus:ring-grab';

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <Card>
      <div className="text-3xl font-bold leading-none text-ink">{value}</div>
      <div className="mt-1.5 text-sm font-semibold">{label}</div>
      {note && <div className="text-xs text-mut">{note}</div>}
    </Card>
  );
}

function OfferForm({ r, view, onDone }: { r: DealerView['requests'][number]; view: DealerView; onDone: (v: DealerView) => void }) {
  const vt = view.vehicle_types.find((t) => t.id === r.type);
  const [price, setPrice] = useState(r.my_offer?.price ?? vt?.ev_price ?? 0);
  const [tradein, setTradein] = useState(r.my_offer?.tradein_value ?? Math.round(((vt?.ev_price ?? 0) * 0.32) / 100) * 100);
  const [months, setMonths] = useState(r.my_offer?.months ?? (r.type === '4W' ? 60 : r.type === '3W' ? 24 : 18));
  const act = useAction();
  const t = useT();
  const daily = (price - tradein) / (months * WORK_DAYS);
  const ok = r.cap == null || daily <= r.cap;

  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = await act.run(() => api.sendOffer(view.dealer.id, { tradeinId: r.id, price, tradeinValue: tradein, months }));
        if (next) onDone(next);
      }}
    >
      <div className="grid grid-cols-3 gap-2 text-sm">
        <label>{t('Trade-in value ($)')}<input className={field} type="number" min={0} step={50} value={tradein} onChange={(e) => setTradein(+e.target.value)} /></label>
        <label>{t('{model} price ($)', { model: vt?.ev_model ?? '' })}<input className={field} type="number" min={0} step={50} value={price} onChange={(e) => setPrice(+e.target.value)} /></label>
        <label>{t('Months')}<input className={field} type="number" min={6} max={72} value={months} onChange={(e) => setMonths(+e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{t('Driver pays')} <b>{money(daily, true)}{t('/day')}</b> {t('from Grab earnings')}</span>
        <Tag tone={ok ? 'green' : 'red'}>{ok ? t('Under {name}’s 30% limit ({cap})', { name: r.driver ?? '', cap: money(r.cap ?? 0, true) }) : t('Above {name}’s 30% limit', { name: r.driver ?? '' })}</Tag>
      </div>
      <ErrorNote error={act.error} />
      <Button disabled={act.busy || !ok}>{r.my_offer ? t('Update offer') : t('Send offer to {name}', { name: r.driver ?? '' })}</Button>
    </form>
  );
}

function PostForm({ view, onDone }: { view: DealerView; onDone: (v: DealerView) => void }) {
  const types = view.vehicle_types;
  const [type, setType] = useState<VType>(types[0]?.id ?? '3W');
  const vt = types.find((t) => t.id === type);
  const [model, setModel] = useState(vt?.ev_model ?? '');
  const [year, setYear] = useState(2024);
  const [km, setKm] = useState(22000);
  const [battery, setBattery] = useState(96);
  const [price, setPrice] = useState(Math.round(((vt?.ev_price ?? 0) * 0.7) / 50) * 50);
  const act = useAction();
  const t = useT();
  const [sent, setSent] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = await act.run(() => api.postListing(view.dealer.id, { type, model, year, km, battery, price }));
        if (next) { onDone(next); setSent(true); setTimeout(() => setSent(false), 4000); }
      }}
    >
      <div className="grid grid-cols-2 gap-2 text-sm">
        <label>{t('Type')}
          <select className={field} value={type} onChange={(e) => { const t = e.target.value as VType; setType(t); setModel(types.find((x) => x.id === t)?.ev_model ?? ''); }}>
            {types.map((x) => <option key={x.id} value={x.id}>{x.id} · {t(x.label)}</option>)}
          </select>
        </label>
        <label>{t('Model')}<input className={field} value={model} onChange={(e) => setModel(e.target.value)} required maxLength={60} /></label>
        <label>{t('Year')}<input className={field} type="number" min={2015} max={new Date().getFullYear()} value={year} onChange={(e) => setYear(+e.target.value)} /></label>
        <label>{t('Kilometres')}<input className={field} type="number" min={0} step={500} value={km} onChange={(e) => setKm(+e.target.value)} /></label>
        <label>{t('Battery health (%)')}<input className={field} type="number" min={50} max={100} value={battery} onChange={(e) => setBattery(+e.target.value)} /></label>
        <label>{t('Price ($)')}<input className={field} type="number" min={100} step={50} value={price} onChange={(e) => setPrice(+e.target.value)} /></label>
      </div>
      <p className="text-xs text-mut">{t('Grab checks the battery figure against the vehicle’s trip and charging data before the listing goes live.')}</p>
      <ErrorNote error={act.error} />
      {sent && <div className="rounded-xl bg-grab-light px-3 py-2 text-sm text-grab-dark">{t('Sent to Grab for battery certification.')}</div>}
      <Button disabled={act.busy}>{t('Post for certification')}</Button>
    </form>
  );
}

const STATUS: Record<string, [string, 'green' | 'sun' | 'red' | 'grey' | 'blue']> = {
  pending: ['Waiting for Grab check', 'sun'],
  certified: ['Live in marketplace', 'green'],
  reserved: ['Test ride booked', 'blue'],
  sold: ['Sold', 'grey'],
  rejected: ['Rejected by Grab', 'red'],
};

const NEXT_LABEL: Record<BookingStatus, string> = {
  confirmed: 'Confirm',
  in_progress: 'Start job',
  done: 'Mark done',
  cancelled: 'Decline',
  requested: 'Reopen',
};

function ServiceBookings({ v, onDone }: { v: DealerView; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  if (!v.service_center) return null;
  const open = v.bookings.filter((b) => !['done', 'cancelled'].includes(b.status));
  const closed = v.bookings.filter((b) => ['done', 'cancelled'].includes(b.status));
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{t('Service bookings')}</h2>
          <div className="text-sm text-mut">{v.service_center.name} · {v.service_center.area} · {v.service_center.hours} · {t('Rating {r}', { r: v.service_center.rating })}</div>
        </div>
        <Tag tone={open.length ? 'sun' : 'grey'}>{t('{n} open', { n: open.length })}</Tag>
      </div>
      <ErrorNote error={act.error} />
      {v.bookings.length === 0 && <Card className="text-mut">{t('No bookings yet. Drivers book from the Service tab in their app.')}</Card>}
      <div className="grid gap-3 md:grid-cols-2">
        {[...open, ...closed].map((b) => (
          <Card key={b.id} className={cx(b.driver === 'Sokha' && b.status === 'requested' && 'border-grab ring-1 ring-grab', ['done', 'cancelled'].includes(b.status) && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <b>{b.driver}</b> · {t(b.service_name)}
                <div className="text-sm text-mut">{b.vehicle ? t(b.vehicle) : b.type} · {t(b.slot)} · {ago(b.created_at)}</div>
              </div>
              <Tag tone={STATUS_TONE[b.status]}>{t(STATUS_LABEL[b.status])}</Tag>
            </div>
            {b.note && <div className="mt-2 rounded-lg bg-paper px-3 py-2 text-sm">“{b.note}”</div>}
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-mut">{t('Price')}</span><b>{b.price ? money(b.price, true) : t('Free')}</b>
            </div>
            {b.next.length > 0 && (
              <div className="mt-3 flex gap-2">
                {b.next.map((n) => (
                  <Button key={n} variant={n === 'cancelled' ? 'danger' : 'primary'} className={n === 'cancelled' ? 'w-auto' : ''} disabled={act.busy}
                    onClick={async () => { const next = await act.run(() => api.setBookingStatus(v.dealer.id, b.id, n)); if (next) onDone(next); }}>
                    {t(NEXT_LABEL[n])}
                  </Button>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}

export default function DealerPortal() {
  const t = useT();
  const [dealerId, setDealerId] = useState(DEFAULT_DEALER_ID);
  const live = useLive(() => api.dealer(dealerId), [dealerId]);
  const sold = useAction();
  const [open, setOpen] = useState<string | null>(null);
  const v = live.data;

  if (!v) return <div className="py-20 text-center text-mut">{live.error ?? t('Loading dealer portal…')}</div>;

  const openReq = v.requests.filter((r) => r.status === 'requested');
  const liveListings = v.listings.filter((l) => ['certified', 'reserved'].includes(l.status)).length;
  const leads = v.listings.filter((l) => l.status === 'reserved').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm text-mut">{t('EV dealer portal')}</div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <span className="h-3 w-3 rounded-full" style={{ background: v.dealer.color }} />{v.dealer.name}
          </h1>
          <div className="text-sm text-mut">{v.dealer.area} · {t('sells {types}', { types: v.dealer.types.join(', ') })}</div>
        </div>
        <label className="text-sm">{t('View as dealer')}
          <select className={cx(field, 'min-w-56')} value={dealerId} onChange={(e) => { setDealerId(e.target.value); setOpen(null); }}>
            {v.dealers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.types.join(', ')})</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('open trade-in requests')} value={openReq.length} note={t('Drivers in a free trial')} />
        <Stat label={t('offers sent')} value={v.offers.length} note={t('{n} accepted', { n: v.offers.filter((o) => o.status === 'accepted').length })} />
        <Stat label={t('used EVs listed')} value={liveListings} note={t('{n} test ride leads', { n: leads })} />
        <Stat label={t('fees owed to Grab')} value={money(v.fees_owed.referral + v.fees_owed.resale + v.fees_owed.service)} note={t('Only on completed sales and services')} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="space-y-3">
          <h2 className="text-lg font-bold">{t('Trade-in requests from trial drivers')}</h2>
          {v.requests.length === 0 && <Card className="text-mut">{t('No requests for {types} yet. They appear when a driver joins a free trial.', { types: v.dealer.types.join(', ') })}</Card>}
          {v.requests.map((r) => {
            const accepted = r.my_offer?.status === 'accepted';
            const lost = r.status === 'valued' && !accepted;
            return (
              <Card key={r.id} className={cx(r.driver === 'Sokha' && r.status === 'requested' && !r.my_offer && 'border-grab ring-1 ring-grab')}>
                <div className="flex flex-wrap items-center gap-3">
                  <VehiclePhoto type={r.type} ev={false} className="h-16 w-24 shrink-0" size={80} />
                  <div className="flex-1">
                    <b>{r.driver}</b> · {r.year} {r.vehicle}
                    <div className="text-sm text-mut">{t('Earns {earn}/day · safe limit {cap}/day', { earn: money(r.earn_day ?? 0), cap: money(r.cap ?? 0, true) })} · {ago(r.created_at)}</div>
                  </div>
                  {accepted ? <Tag>{t('Won · driver accepted')}</Tag>
                    : lost ? <Tag tone="grey">{t('Driver chose another dealer')}</Tag>
                    : r.my_offer ? <Tag tone="blue">{t('Offer sent · {value} trade-in', { value: money(r.my_offer.tradein_value) })}</Tag>
                    : <Tag tone="sun">{t('Needs valuation')}</Tag>}
                  {r.competing > 0 && r.status === 'requested' && <Tag tone="grey">{t('{n} competing offer(s)', { n: r.competing })}</Tag>}
                </div>
                {r.status === 'requested' && (
                  open === r.id
                    ? <OfferForm r={r} view={v} onDone={(next) => { live.setData(next); setOpen(null); }} />
                    : <Button variant="ghost" className="mt-3" onClick={() => setOpen(r.id)}>{r.my_offer ? t('Change offer') : t('Value trade-in and send offer')}</Button>
                )}
              </Card>
            );
          })}
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold">{t('Post a used EV')}</h2>
          <Card><PostForm key={v.dealer.id} view={v} onDone={live.setData} /></Card>
        </section>
      </div>

      <ServiceBookings v={v} onDone={live.setData} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t('My listings and leads')}</h2>
        <ErrorNote error={sold.error} />
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-paper text-left text-mut">
              <tr><th className="px-4 py-2">{t('Vehicle')}</th><th className="px-4 py-2">{t('Battery')}</th><th className="px-4 py-2">{t('Price')}</th><th className="px-4 py-2">{t('Status')}</th><th className="px-4 py-2">{t('Lead')}</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody>
              {v.listings.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-mut">{t('No listings yet.')}</td></tr>}
              {v.listings.map((l) => (
                <tr key={l.id} className="border-t border-line">
                  <td className="px-4 py-2.5"><b>{l.year} {l.model}</b><div className="text-xs text-mut">{l.km.toLocaleString()} km{l.seller ? ` · ${t('sold for {name}', { name: l.seller })}` : ''}</div></td>
                  <td className="px-4 py-2.5"><Battery pct={l.battery} /></td>
                  <td className="px-4 py-2.5 font-semibold">{money(l.price)}</td>
                  <td className="px-4 py-2.5"><Tag tone={STATUS[l.status][1]}>{t(STATUS[l.status][0])}</Tag></td>
                  <td className="px-4 py-2.5">{l.lead ?? <span className="text-mut">–</span>}</td>
                  <td className="px-4 py-2.5 text-right">
                    {l.status === 'reserved' && (
                      <button disabled={sold.busy} onClick={async () => { const n = await sold.run(() => api.markSold(v.dealer.id, l.id)); if (n) live.setData(n); }} className="rounded-lg bg-grab px-3 py-1.5 font-semibold text-white">{t('Mark sold')}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
