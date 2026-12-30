import { useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, dateTime, day as dueDay, money, type HostHome } from '../api';
import { useAction, useLive } from '../hooks';
import { useLang, useT } from '../i18n';
import { Button, cx, ErrorNote, VehiclePhoto } from '../ui';
import { enter, session } from './bridge';

// A stand-in for the driver app that would open EV360. It shows only what a ride platform knows about its driver.
// It has its own look and never uses Grab's logo or copies its screens.

/** t(...) needs whole sentences, so one day back has its own. */
const ago = (t: ReturnType<typeof useT>, day: number) => (day === 1 ? t('Last working day') : day === 2 ? t('The working day before') : t('{n} working days ago', { n: day - 1 }));

type Tab = 'home' | 'earnings' | 'account';

const icon = (d: string) => ({ on }: { on?: boolean }) => (
  <svg viewBox="0 0 24 24" className="size-6" fill={on ? 'currentColor' : 'none'} fillOpacity={0.16} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
const HomeIcon = icon('M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-3.8v-5.7H9.3v5.7H5.5A1.5 1.5 0 0 1 4 19z');
const EarnIcon = icon('M5 20V12h3.5v8zM10.25 20V7h3.5v13zM15.5 20V3.8H19V20z');
const UserIcon = icon('M12 12.2a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8zM4.5 20.5c.7-3.700 3.700-5.700 7.5-5.700s6.8 2 7.5 5.700z');
const EyeIcon = icon('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.600 2.8 2.8 0 0 0 0 5.600z');
const CheckIcon = icon('M5 12.8 9.8 17.5 19 7.5');

const TABS: { id: Tab; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'earnings', label: 'Earnings', Icon: EarnIcon },
  { id: 'account', label: 'Account', Icon: UserIcon },
];

/** The last seven working days, oldest first. Tap one to see it. */
function Week({ days, picked, pick }: { days: HostHome['days']; picked: number; pick: (day: number) => void }) {
  const t = useT();
  const week = days.slice(0, 7).reverse();
  const most = Math.max(...week.map((d) => d.earnings));
  return (
    <div className="flex h-18 items-end gap-2" role="group" aria-label={t('Last 7 working days')}>
      {week.map((d) => (
        <button key={d.day} onClick={() => pick(d.day)} aria-pressed={picked === d.day} aria-label={`${money(d.earnings, true)}, ${t('{n} trips', { n: d.trips })}`} className="flex h-full flex-1 items-end">
          <span className={cx('w-full rounded-lg transition-all duration-500', picked === d.day ? 'bg-[#7ff0ae]' : 'bg-white/20')} style={{ height: `${Math.max(12, (d.earnings / most) * 100)}%` }} />
        </button>
      ))}
    </div>
  );
}

const Stat = ({ value, label }: { value: ReactNode; label: string }) => (
  <div className="flex-1 text-center"><div className="text-xl font-bold tabular-nums">{value}</div><div className="text-xs text-mut">{label}</div></div>
);

/** What EV360 has to say right now, in one line. */
function useNews(h: HostHome) {
  const t = useT();
  const { stage, offers, handover_at, handover_ok, check, next_payment: pay } = h.ev360;
  if (stage === 'requested') return offers > 0 ? (offers === 1 ? t('An offer is waiting for you') : t('{n} offers are waiting for you', { n: offers })) : t('Dealers are looking at your request');
  if (h.ev360.cancelled) return t('The dealer cancelled your visit. Pick another time');
  if (check) {
    if (check.done) return t('The dealer checked your vehicle. See the result');
    if (!check.at) return t('Book a day for your vehicle check');
    return `${t(check.ok ? 'Vehicle check confirmed' : 'Waiting for the dealer to confirm.')} · ${dateTime(check.at)}`;
  }
  if (stage === 'accepted') return t('Pick a time to collect your EV');
  if (stage === 'handover') return `${t(handover_ok ? 'Handover confirmed' : 'Waiting for the dealer to confirm.')} · ${dateTime(handover_at!)}`;
  if (stage === 'completed' && pay) return pay.late ? t('Payment of {amount} is overdue', { amount: money(pay.amount, true) }) : t('Next payment {amount}, due {date}', { amount: money(pay.amount, true), date: dueDay(pay.due) });
  if (stage === 'completed') return t('You drive electric now');
  return null;
}

function Home({ h, open }: { h: HostHome; open: () => void }) {
  const t = useT();
  const news = useNews(h);
  const [shown, setShown] = useState(true);
  const [day, setDay] = useState(1);
  const d = h.days.find((x) => x.day === day);
  const type = h.driver.type;
  return (
    <>
      <section className="relative overflow-hidden rounded-b-[28px] bg-gradient-to-b from-[#00603f] to-[#00332a] px-5 pt-4 pb-14 text-white">
        <svg viewBox="0 0 260 272" className="pointer-events-none absolute -top-10 -right-24 h-72 opacity-[.07]" aria-hidden><g fill="none" stroke="#fff" strokeWidth="65" strokeLinecap="round"><path d="M227 32.5H84A51.5 51.5 0 0 0 84 135.5" /><path d="M188 135.5H84A52 52 0 0 0 84 239.5H227" /></g></svg>
        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-white/15 text-lg font-bold">{h.driver.name[0]}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-lg font-semibold">{t('Hello, {name}', { name: h.driver.name })}</div>
            <div className="text-sm text-white/70">{h.driver.old_vehicle} · {h.driver.old_year}</div>
          </div>
          <LangSwitch dark />
        </div>
        {d ? (
          <div className="relative mt-4">
            <div className="flex items-center gap-2 text-sm text-white/75">
              {ago(t, day)}
              <button onClick={() => setShown(!shown)} aria-pressed={!shown} aria-label={t('Hide or show earnings')} className="-my-2 grid size-10 place-items-center"><EyeIcon on={shown} /></button>
            </div>
            <div className="text-[44px] leading-none font-bold tracking-tight tabular-nums">{shown ? money(d.earnings, true) : '$ ••••'}</div>
            <div className="mt-2 text-sm text-white/75">{t('{n} trips', { n: d.trips })} · {t('{n} km', { n: d.km })}</div>
            <div className="mt-4"><Week days={h.days} picked={day} pick={setDay} /></div>
          </div>
        ) : <p className="relative mt-6 text-white/75">{t('No trips recorded yet.')}</p>}
      </section>

      <div className="relative -mt-9 space-y-4 px-4 pb-6">
        {h.total.days > 0 && (
          <div className="flex divide-x divide-line rounded-2xl bg-white py-4 shadow-[0_6px_24px_rgba(0,51,42,.10)]">
            <Stat value={h.total.trips} label={t('trips')} />
            <Stat value={h.total.km.toLocaleString('en-US')} label={t('km')} />
            <Stat value={shown ? money(h.total.earnings) : '•••'} label={t('in {n} days', { n: h.total.days })} />
          </div>
        )}

        <button onClick={open} className="group block w-full overflow-hidden rounded-3xl bg-white text-left shadow-[0_6px_24px_rgba(0,51,42,.10)] transition active:scale-[.985]">
          <div className="flex items-center justify-between gap-2 bg-[#e3f5ea] pl-5">
            <img src="/logo.svg" alt="Grab EV360" className="h-6 shrink-0" />
            <img src={`/vehicles/ev-${type.toLowerCase()}.jpg`} alt="" className="h-34 min-w-0 object-cover" />
          </div>
          <div className="space-y-3 p-5">
            <div>
              <div className="text-xl leading-7 font-bold tracking-tight">{news ?? t('See what an EV saves you')}</div>
              {!news && (
                <p className="mt-1 text-mut">
                  {h.total.days > 0 ? t('You drive about {km} km a day. See your saving and a safe monthly plan, without filling in forms.', { km: Math.round(h.total.km / h.total.days) }) : t('See your saving and a safe monthly plan, without filling in forms.')}
                </p>
              )}
            </div>
            <span className="flex min-h-12 items-center justify-center rounded-xl bg-brand font-semibold text-white transition group-hover:bg-brand-dark">{t(news ? 'Open EV360' : 'See my savings')}</span>
          </div>
        </button>
      </div>
    </>
  );
}

function Earnings({ h }: { h: HostHome }) {
  const t = useT();
  const most = Math.max(...h.days.map((d) => d.earnings));
  return (
    <div className="space-y-4 px-4 pt-5 pb-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('Earnings')}</h1>
      <div className="rounded-2xl bg-white p-5">
        <div className="text-sm text-mut">{t('Your last {n} working days', { n: h.total.days })}</div>
        <div className="text-4xl font-bold tracking-tight tabular-nums">{money(h.total.earnings)}</div>
        {h.driver.debt_day > 0 && (
          <div className="mt-4 flex justify-between gap-3 border-t border-line pt-3 text-sm"><span className="text-mut">{t('Loan repayments taken from earnings')}</span><b className="whitespace-nowrap">−{money(h.driver.debt_day, true)}{t('/day')}</b></div>
        )}
      </div>
      <ul className="divide-y divide-line rounded-2xl bg-white px-5">
        {h.days.map((d) => (
          <li key={d.day} className="py-3">
            <div className="flex items-baseline justify-between"><span className="font-medium">{ago(t, d.day)}</span><b className="tabular-nums">{money(d.earnings, true)}</b></div>
            <div className="mt-1.5 flex items-center gap-3 text-sm text-mut">
              <span className="h-1.5 flex-1 rounded-full bg-paper"><span className="block h-full rounded-full bg-brand" style={{ width: `${(d.earnings / most) * 100}%` }} /></span>
              <span className="tabular-nums">{t('{n} trips', { n: d.trips })} · {t('{n} km', { n: d.km })}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Account({ h, become }: { h: HostHome; become: (id: string) => void }) {
  const t = useT();
  const all = useLive(() => api.hostDrivers(), [], 60_000);
  const allowed = session.driver() === h.driver.id;
  const [, redraw] = useState(0);
  return (
    <div className="space-y-4 px-4 pt-5 pb-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('Account')}</h1>
      <div className="overflow-hidden rounded-2xl bg-white">
        <VehiclePhoto type={h.driver.type} ev={false} className="h-40 w-full rounded-none" />
        <div className="space-y-1 p-5">
          <div className="text-lg font-semibold">{h.driver.name}</div>
          <div className="text-mut">{h.driver.old_vehicle} · {h.driver.old_year}</div>
          <div className="text-mut">{t('Driving for {n} months', { n: h.driver.months_driving })}</div>
        </div>
      </div>
      <div className="rounded-2xl bg-white p-5">
        <div className="font-semibold">{t('Apps that can see my data')}</div>
        {allowed ? (
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><img src="/favicon.svg" alt="" className="size-8" />Grab EV360</span>
            <Button variant="ghost" className="w-auto" onClick={() => { session.end(); redraw((n) => n + 1); }}>{t('Stop sharing')}</Button>
          </div>
        ) : <p className="mt-1 text-sm text-mut">{t('None right now.')}</p>}
      </div>
      <label className="block rounded-2xl border border-dashed border-line bg-white/60 p-5 text-sm">
        <span className="font-semibold">{t('Demo only: be another test driver')}</span>
        <select className="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-base" value={h.driver.id} onChange={(e) => become(e.target.value)}>
          {(all.data ?? [h.driver]).map((d) => <option key={d.id} value={d.id}>{d.name} · {d.type} · {d.old_vehicle}</option>)}
        </select>
      </label>
    </div>
  );
}

function LangSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <div className={cx('flex rounded-full p-0.5 text-xs font-semibold', dark ? 'bg-white/15' : 'bg-paper')} role="group" aria-label="Language / ភាសា">
      {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([code, label]) => (
        <button key={code} onClick={() => setLang(code)} aria-pressed={lang === code} className={cx('h-9 rounded-full px-3', lang === code ? 'bg-white text-forest' : dark ? 'text-white/80' : 'text-mut')}>{label}</button>
      ))}
    </div>
  );
}

/** Asked once, by the driver app, before EV360 sees anything. */
function Consent({ h, onClose, onDone }: { h: HostHome; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const act = useAction();
  const items: [string, string][] = [
    [t('Your name and months driving'), `${h.driver.name} · ${t('{n} months', { n: h.driver.months_driving })}`],
    [t('Your vehicle'), `${h.driver.old_vehicle} · ${h.driver.old_year}`],
    [t('Trips and distance per day'), h.total.days ? t('Your last {n} working days', { n: h.total.days }) : t('No trips recorded yet.')],
    [t('Earnings and loan repayments per day'), t('Used only to keep your plan within a safe limit')],
  ];
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 fade" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t('Share your data with EV360?')} className="sheet max-h-[92vh] w-full max-w-[430px] overflow-y-auto rounded-t-[28px] bg-white px-5 pt-3 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-line" />
        <img src="/favicon.svg" alt="" className="size-14" />
        <h2 className="mt-4 text-2xl leading-8 font-bold tracking-tight">{t('Share your data with EV360?')}</h2>
        <p className="mt-1 text-mut">{t('So you do not have to type it again. You can stop sharing at any time in Account.')}</p>
        <ul className="mt-5 space-y-3.5">
          {items.map(([what, detail]) => (
            <li key={what} className="flex gap-3"><span className="mt-0.5 shrink-0 text-brand"><CheckIcon /></span><span className="leading-snug"><b className="font-semibold">{what}</b><br /><span className="text-sm text-mut">{detail}</span></span></li>
          ))}
        </ul>
        <p className="mt-5 rounded-xl bg-paper p-3 text-sm text-mut">{t('Not shared: your phone number, passengers or where you are. Until you accept an offer, dealers see only the vehicle you trade in, any loan on it, and your safe limit.')}</p>
        <div className="mt-5 space-y-2">
          <ErrorNote error={act.error && t(act.error)} />
          <Button disabled={act.busy} className="min-h-12" onClick={async () => { if (await act.run(async () => { await enter(h.driver.id); return true; })) onDone(); }}>{t('Allow and open')}</Button>
          <button className="min-h-11 w-full font-semibold text-mut" onClick={onClose}>{t('Not now')}</button>
        </div>
      </div>
    </div>
  );
}

export default function HostApp() {
  const t = useT();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const id = params.get('as') ?? session.driver() ?? 'drv_test_3';
  const live = useLive(() => api.hostHome(id), [id]);
  const [tab, setTab] = useState<Tab>('home');
  const [asking, setAsking] = useState(false);
  const h = live.data;
  if (!h) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-[#eef3f1]">
      <div className="flex-1">
        {live.error && <div className="p-4"><ErrorNote error={t(live.error)} /></div>}
        {tab === 'home' && <Home h={h} open={() => (session.driver() === id ? go('/driver') : setAsking(true))} />}
        {tab === 'earnings' && <Earnings h={h} />}
        {tab === 'account' && <Account h={h} become={(next) => { session.end(); setParams({ as: next }, { replace: true }); setTab('home'); }} />}
        <p className="px-6 pb-6 text-center text-[11px] text-mut">{t('A stand-in driver app for this demo, with test data.')}<br />{t('Team concept for Grab × DICHI Techpreneur 2.0. Not an official Grab product.')}</p>
      </div>
      <nav className="sticky bottom-0 z-10 flex border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {TABS.map(({ id: x, label, Icon }) => (
          <button key={x} onClick={() => { setTab(x); window.scrollTo(0, 0); }} aria-current={tab === x ? 'page' : undefined} className={cx('flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold', tab === x ? 'text-brand-dark' : 'text-mut')}><Icon on={tab === x} />{t(label)}</button>
        ))}
      </nav>
      {asking && <Consent h={h} onClose={() => setAsking(false)} onDone={() => go('/driver')} />}
    </div>
  );
}
