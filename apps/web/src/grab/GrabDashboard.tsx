import { api, ago, money, type Catalog, type GrabView } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { Battery, Button, Card, cx, ErrorNote, Panel, Tag, VehiclePhoto } from '../ui';
import SupportInbox from './SupportInbox';

const ACTOR: Record<string, [string, string]> = {
  driver: ['Driver', 'bg-[#e4edfb] text-[#2a6fdb]'],
  dealer: ['Dealer', 'bg-sun-light text-sun-dark'],
  grab: ['Grab', 'bg-grab-light text-grab-dark'],
  system: ['System', 'bg-paper text-mut'],
};

function Kpi({ label, value, note, accent }: { label: string; value: string | number; note?: string; accent?: boolean }) {
  return (
    <Card tone={accent ? 'hero' : undefined}>
      <div className="text-4xl font-bold leading-none">{value}</div>
      <div className={cx('mt-1.5 text-sm font-semibold', accent ? 'text-white' : 'text-ink')}>{label}</div>
      {note && <div className={cx('text-xs', accent ? 'text-white/85' : 'text-mut')}>{note}</div>}
    </Card>
  );
}

function Funnel({ steps }: { steps: GrabView['funnel'] }) {
  const t = useT();
  const max = steps[0]?.value || 1;
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => (
        <li key={s.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{t(s.label)}</span>
            <span><b>{s.value.toLocaleString()}</b>{i > 0 && <span className="ml-2 text-xs text-mut">{t('{pct}% of previous', { pct: ((s.value / steps[i - 1].value) * 100).toFixed(0) })}</span>}</span>
          </div>
          <div className="h-3 rounded-full bg-paper">
            <div className="h-full rounded-full bg-grab transition-all duration-700" style={{ width: `${Math.max(1.5, (s.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function GrabDashboard() {
  const t = useT();
  const live = useLive(() => api.grab());
  const catalog = useLive<Catalog>(() => api.catalog(), [], 60000);
  const act = useAction();
  const v = live.data;
  if (!v) return <div className="py-20 text-center text-mut">{live.error ?? t('Loading Grab dashboard…')}</div>;

  const certify = async (id: string, approve: boolean) => {
    const next = await act.run(() => api.certify(id, approve));
    if (next) live.setData(next);
  };
  const reply = async (id: string, data: { message?: string; resolve?: boolean }) => {
    const next = await act.run(() => api.replyTicket(id, data));
    if (next) live.setData(next);
  };

  return (
    <div className="flex flex-col gap-4 lg:h-full">
      <div className="shrink-0">
        <div className="text-sm text-mut">{t('Grab Cambodia · EV360 operations')}</div>
        <h1 className="text-xl font-bold">{t('Every driver, dealer and battery in one place')}</h1>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi accent label={t('drivers switched (sample data)')} value={v.kpis.switched} note={v.kpis.live_switches ? t('+{n} during this demo', { n: v.kpis.live_switches }) : t('Phnom Penh pilot')} />
        <Kpi label={t('certified used EVs live')} value={v.kpis.certified} note={t('{n} waiting for battery check', { n: v.kpis.pending })} />
        <Kpi label={t('tonnes of CO₂ avoided a year')} value={v.kpis.co2_tonnes} note={t('About 1.9 t per switched vehicle')} />
        <Kpi label={t('service bookings open')} value={v.kpis.services_open} note={t('{n} completed at partner centers', { n: v.kpis.services_done })} />
      </div>

      <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-3">
        <Panel title={t('Battery certification queue')}>
          <p className="text-sm text-mut">{t('A dealer’s battery figure is checked against the vehicle’s trip and charging data. Approved listings go live in the driver marketplace immediately.')}</p>
          <ErrorNote error={act.error} />
          {v.queue.length === 0 && <Card className="text-center text-mut">{t('Queue is clear. New dealer listings appear here.')}</Card>}
          {v.queue.map((l) => {
            // Demo rule: EV360 resales come with Grab's own certificate; very high-km dealer listings show a small gap.
            const tripData = l.seller_id ? l.battery : Math.max(50, l.battery - (l.km > 80000 ? 2 : 0));
            const match = Math.abs(tripData - l.battery) <= 1;
            return (
              <Card key={l.id}>
                <div className="flex flex-wrap items-center gap-3">
                  <VehiclePhoto type={l.type} model={l.model} className="h-16 w-24 shrink-0" size={80} />
                  <div className="flex-1">
                    <b>{l.year} {l.model}</b> · {l.dealer}
                    <div className="text-sm text-mut">{l.km.toLocaleString()} km · {money(l.price)} · {ago(l.created_at)}{l.seller_id ? ` · ${t('EV360 driver resale')}` : ''}</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-paper p-3 text-sm">
                  <div><div className="text-mut">{t('Dealer says')}</div><Battery pct={l.battery} /></div>
                  <div><div className="text-mut">{t('Trip and charging data')}</div><Battery pct={tripData} /></div>
                </div>
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <Tag tone={match ? 'green' : 'sun'}>{match ? t('Data matches') : t('Small gap: check before approving')}</Tag>
                </div>
                <div className="mt-3 grid grid-cols-[2fr_1fr] gap-2">
                  <Button disabled={act.busy} onClick={() => certify(l.id, true)}>{t('Certify and publish')}</Button>
                  <Button variant="danger" disabled={act.busy} onClick={() => certify(l.id, false)}>{t('Reject')}</Button>
                </div>
              </Card>
            );
          })}
          <h3 className="pt-1 text-sm font-bold">{t('Driver funnel')}</h3>
          <Card><Funnel steps={v.funnel} /></Card>
        </Panel>

        <SupportInbox tickets={v.support ?? []} open={v.kpis.support_open ?? 0} busy={act.busy} reply={reply} />

        <Panel title={t('Grab earns at every step')}>
          <Card className="space-y-2 text-sm">
            <div className="flex justify-between"><span>{t('Dealer referral fees (2.5% per sale)')}</span><b>{money(v.revenue.referral)}</b></div>
            <div className="flex justify-between"><span>{t('EV360 Care daily fees so far')}</span><b>{money(v.revenue.care_daily)}</b></div>
            <div className="flex justify-between"><span>{t('Service center commissions (10%)')}</span><b>{money(v.revenue.service, true)}</b></div>
            <div className="flex justify-between"><span>{t('Used EV resale fees ($50 each)')}</span><b>{money(v.revenue.resale)}</b></div>
            <div className="flex justify-between border-t border-line pt-2"><span>{t('Revenue per driver, 2 years')}</span><b>{money(v.revenue.per_driver_2y)}</b></div>
            <p className="pt-1 text-xs text-mut">{t('Live figures from this demo’s data. Grab never owns a vehicle or lends money.')}</p>
          </Card>

          <h3 className="pt-1 text-sm font-bold">{t('Who pays Grab, by plan')}</h3>
          <Card className="space-y-2 text-sm">
            {(catalog.data?.plans ?? []).map((p) => (
              <div key={p.id} className="border-b border-line pb-2 last:border-0 last:pb-0">
                <div className="flex justify-between gap-2"><b>{p.name}</b><span className="text-xs text-mut">{t('Driver pays')}: {t(p.driver_pays)}</span></div>
                <div>{t(p.grab_earns)}</div>
                <div className="text-xs text-mut">{t(p.example)}</div>
              </div>
            ))}
            <p className="text-xs text-mut">{t('Shown to Grab only. Drivers see what they get and what they pay.')}</p>
          </Card>

          <h3 className="pt-1 text-sm font-bold">{t('Live activity')}</h3>
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {v.events.map((e) => (
                <li key={e.id} className="pop flex gap-3 px-4 py-3 text-sm">
                  <span className={cx('h-fit shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold', ACTOR[e.actor][1])}>{t(ACTOR[e.actor][0])}</span>
                  <span className="flex-1">{e.text}<span className="block text-xs text-mut">{ago(e.created_at)}</span></span>
                </li>
              ))}
            </ul>
          </Card>
        </Panel>
      </div>
    </div>
  );
}
