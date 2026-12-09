import { useState } from 'react';
import { api, ago, DEFAULT_DEALER_ID, money, type DealerView, type VType } from '../api';
import { useAction, useLive } from '../hooks';
import { Battery, Button, Card, cx, ErrorNote, Tag, Vehicle } from '../ui';

const WORK_DAYS = 26;
const field = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-grab focus:ring-1 focus:ring-grab';

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <Card>
      <div className="text-sm text-mut">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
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
        <label>Trade-in value ($)<input className={field} type="number" min={0} step={50} value={tradein} onChange={(e) => setTradein(+e.target.value)} /></label>
        <label>{vt?.ev_model} price ($)<input className={field} type="number" min={0} step={50} value={price} onChange={(e) => setPrice(+e.target.value)} /></label>
        <label>Months<input className={field} type="number" min={6} max={72} value={months} onChange={(e) => setMonths(+e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>Driver pays <b>{money(daily, true)}/day</b> from Grab earnings</span>
        <Tag tone={ok ? 'green' : 'red'}>{ok ? `Under ${r.driver}’s 30% limit (${money(r.cap ?? 0, true)})` : `Above ${r.driver}’s 30% limit`}</Tag>
      </div>
      <ErrorNote error={act.error} />
      <Button disabled={act.busy || !ok}>{r.my_offer ? 'Update offer' : `Send offer to ${r.driver}`}</Button>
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
        <label>Type
          <select className={field} value={type} onChange={(e) => { const t = e.target.value as VType; setType(t); setModel(types.find((x) => x.id === t)?.ev_model ?? ''); }}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.label}</option>)}
          </select>
        </label>
        <label>Model<input className={field} value={model} onChange={(e) => setModel(e.target.value)} required maxLength={60} /></label>
        <label>Year<input className={field} type="number" min={2015} max={new Date().getFullYear()} value={year} onChange={(e) => setYear(+e.target.value)} /></label>
        <label>Kilometres<input className={field} type="number" min={0} step={500} value={km} onChange={(e) => setKm(+e.target.value)} /></label>
        <label>Battery health (%)<input className={field} type="number" min={50} max={100} value={battery} onChange={(e) => setBattery(+e.target.value)} /></label>
        <label>Price ($)<input className={field} type="number" min={100} step={50} value={price} onChange={(e) => setPrice(+e.target.value)} /></label>
      </div>
      <p className="text-xs text-mut">Grab checks the battery figure against the vehicle’s trip and charging data before the listing goes live.</p>
      <ErrorNote error={act.error} />
      {sent && <div className="rounded-xl bg-grab-light px-3 py-2 text-sm text-grab-dark">Sent to Grab for battery certification.</div>}
      <Button disabled={act.busy}>Post for certification</Button>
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

export default function DealerPortal() {
  const [dealerId, setDealerId] = useState(DEFAULT_DEALER_ID);
  const live = useLive(() => api.dealer(dealerId), [dealerId]);
  const sold = useAction();
  const [open, setOpen] = useState<string | null>(null);
  const v = live.data;

  if (!v) return <div className="py-20 text-center text-mut">{live.error ?? 'Loading dealer portal…'}</div>;

  const openReq = v.requests.filter((r) => r.status === 'requested');
  const liveListings = v.listings.filter((l) => ['certified', 'reserved'].includes(l.status)).length;
  const leads = v.listings.filter((l) => l.status === 'reserved').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-sm text-mut">EV dealer portal</div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <span className="h-3 w-3 rounded-full" style={{ background: v.dealer.color }} />{v.dealer.name}
          </h1>
          <div className="text-sm text-mut">{v.dealer.area} · sells {v.dealer.types.join(', ')}</div>
        </div>
        <label className="text-sm">View as dealer
          <select className={cx(field, 'min-w-56')} value={dealerId} onChange={(e) => { setDealerId(e.target.value); setOpen(null); }}>
            {v.dealers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.types.join(', ')})</option>)}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open trade-in requests" value={openReq.length} note="Drivers in a free trial" />
        <Stat label="Offers sent" value={v.offers.length} note={`${v.offers.filter((o) => o.status === 'accepted').length} accepted`} />
        <Stat label="Live used listings" value={liveListings} note={`${leads} test ride lead${leads === 1 ? '' : 's'}`} />
        <Stat label="Fees owed to Grab" value={money(v.fees_owed.referral + v.fees_owed.resale)} note="Only on completed sales" />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Trade-in requests from trial drivers</h2>
          {v.requests.length === 0 && <Card className="text-mut">No requests for {v.dealer.types.join(', ')} yet. They appear when a driver joins a free trial.</Card>}
          {v.requests.map((r) => {
            const accepted = r.my_offer?.status === 'accepted';
            const lost = r.status === 'valued' && !accepted;
            return (
              <Card key={r.id} className={cx(r.driver === 'Sokha' && r.status === 'requested' && !r.my_offer && 'border-grab ring-1 ring-grab')}>
                <div className="flex flex-wrap items-center gap-3">
                  <Vehicle type={r.type} color="#617066" size={52} />
                  <div className="flex-1">
                    <b>{r.driver}</b> · {r.year} {r.vehicle}
                    <div className="text-sm text-mut">Earns {money(r.earn_day ?? 0)}/day · safe limit {money(r.cap ?? 0, true)}/day · {ago(r.created_at)}</div>
                  </div>
                  {accepted ? <Tag>Won · driver accepted</Tag>
                    : lost ? <Tag tone="grey">Driver chose another dealer</Tag>
                    : r.my_offer ? <Tag tone="blue">Offer sent · {money(r.my_offer.tradein_value)} trade-in</Tag>
                    : <Tag tone="sun">Needs valuation</Tag>}
                  {r.competing > 0 && r.status === 'requested' && <Tag tone="grey">{r.competing} competing offer{r.competing > 1 ? 's' : ''}</Tag>}
                </div>
                {r.status === 'requested' && (
                  open === r.id
                    ? <OfferForm r={r} view={v} onDone={(next) => { live.setData(next); setOpen(null); }} />
                    : <Button variant="ghost" className="mt-3" onClick={() => setOpen(r.id)}>{r.my_offer ? 'Change offer' : 'Value trade-in and send offer'}</Button>
                )}
              </Card>
            );
          })}
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold">Post a used EV</h2>
          <Card><PostForm key={v.dealer.id} view={v} onDone={live.setData} /></Card>
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">My listings and leads</h2>
        <ErrorNote error={sold.error} />
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-paper text-left text-mut">
              <tr><th className="px-4 py-2">Vehicle</th><th className="px-4 py-2">Battery</th><th className="px-4 py-2">Price</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Lead</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody>
              {v.listings.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-mut">No listings yet.</td></tr>}
              {v.listings.map((l) => (
                <tr key={l.id} className="border-t border-line">
                  <td className="px-4 py-2.5"><b>{l.year} {l.model}</b><div className="text-xs text-mut">{l.km.toLocaleString()} km{l.seller ? ` · sold for ${l.seller}` : ''}</div></td>
                  <td className="px-4 py-2.5"><Battery pct={l.battery} /></td>
                  <td className="px-4 py-2.5 font-semibold">{money(l.price)}</td>
                  <td className="px-4 py-2.5"><Tag tone={STATUS[l.status][1]}>{STATUS[l.status][0]}</Tag></td>
                  <td className="px-4 py-2.5">{l.lead ?? <span className="text-mut">–</span>}</td>
                  <td className="px-4 py-2.5 text-right">
                    {l.status === 'reserved' && (
                      <button disabled={sold.busy} onClick={async () => { const n = await sold.run(() => api.markSold(v.dealer.id, l.id)); if (n) live.setData(n); }} className="rounded-lg bg-grab px-3 py-1.5 font-semibold text-white">Mark sold</button>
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
