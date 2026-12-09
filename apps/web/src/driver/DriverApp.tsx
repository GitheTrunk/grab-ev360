import { useEffect, useState } from 'react';
import { api, type Catalog, type DriverView } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { cx, ErrorNote } from '../ui';
import { SCREENS, type ScreenId, type ScreenProps } from './screens';

const GROUPS: { title: string; ids: ScreenId[] }[] = [
  { title: 'Pre-journey', ids: ['home', 'savings', 'trial', 'offers', 'switch'] },
  { title: 'Experience', ids: ['pay', 'charge', 'service', 'plans'] },
  { title: 'Post-experience', ids: ['own'] },
  { title: 'Marketplace', ids: ['market'] },
];

const NAV: { id: ScreenId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z' },
  { id: 'savings', label: 'EV360', icon: 'M13 2L4 14h7l-1 8 9-12h-7z' },
  { id: 'charge', label: 'Charge', icon: 'M7 2h8v4h2v14H5V6h2zm2 6v5h2l-1 5 4-7h-2l1-3z' },
  { id: 'market', label: 'Used EVs', icon: 'M10 3H3v7l11 11 7-7zM7.5 9A1.5 1.5 0 107.5 6a1.5 1.5 0 000 3z' },
  { id: 'service', label: 'Service', icon: 'M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z' },
];

function startScreen(v: DriverView): ScreenId {
  switch (v.driver.stage) {
    case 'interested': return 'home';
    case 'trial':
    case 'offers': return 'trial';
    case 'switched': return 'switch';
    case 'paying': return 'pay';
    case 'owner': return 'own';
  }
}

export default function DriverApp() {
  const t = useT();
  const live = useLive(() => api.driver());
  const catalog = useLive<Catalog>(() => api.catalog(), [], 60000);
  const act = useAction();
  const fromHash = () => {
    const h = window.location.hash.slice(1) as ScreenId;
    return h in SCREENS ? h : null;
  };
  const [screen, setScreenState] = useState<ScreenId | null>(fromHash);
  const setScreen = (s: ScreenId) => {
    setScreenState(s);
    window.history.replaceState(null, '', `#${s}`);
  };
  useEffect(() => {
    const on = () => { const h = fromHash(); if (h) setScreenState(h); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (live.data && !screen) setScreen(startScreen(live.data));
  }, [live.data, screen]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const v = live.data;
  const cur = screen ?? 'home';
  const Screen = SCREENS[cur];

  const props: ScreenProps | null = v && catalog.data
    ? {
        v,
        catalog: catalog.data,
        busy: act.busy,
        go: (s) => setScreen(s),
        toast: setToast,
        act: async (fn, then, msg) => {
          const next = await act.run(fn);
          if (next) {
            live.setData(next);
            if (msg) setToast(msg);
            if (then) setScreen(then);
          }
        },
      }
    : null;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold leading-tight">{t('Sokha’s Grab Driver app')}</h1>
          <p className="mt-1 text-mut">{t('The EV360 tab, end to end. Every button writes to the live API, so the dealer and Grab views update too.')}</p>
        </div>
        <nav className="space-y-3" aria-label="Lifecycle steps">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-mut">{t(g.title)}</div>
              <ul className="grid gap-1.5">
                {g.ids.map((id) => {
                  const s = SCREENS[id];
                  const n = Object.keys(SCREENS).indexOf(id) + 1;
                  return (
                    <li key={id}>
                      <button
                        onClick={() => setScreen(id)}
                        className={cx(
                          'flex min-h-11 w-full items-center gap-2.5 rounded-xl border bg-white px-3 py-2 text-left',
                          cur === id ? 'border-grab ring-1 ring-grab' : 'border-line hover:border-grab/50',
                        )}
                      >
                        <b className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs', cur === id ? 'bg-grab text-white' : 'bg-grab-light text-grab-dark')}>{n}</b>
                        <span className="leading-tight">
                          {t(s.step)}
                          <small className="block text-xs text-mut">{t(s.hint)}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <section className="grid justify-items-center">
        <div className="relative flex h-[800px] w-[390px] max-w-full flex-col overflow-hidden rounded-[44px] border-[10px] border-[#111] bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.35)]">
          <div className="flex h-8 shrink-0 items-center justify-between px-6 text-xs font-semibold">
            <span>9:41</span>
            <span className="h-5 w-24 rounded-full bg-[#111]" />
            <span>5G ▮▮▮</span>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 px-4 pb-3 pt-1">
            {cur !== 'home' && (
              <button onClick={() => setScreen('home')} aria-label={t('Back to home')} className="grid h-9 w-9 place-items-center rounded-full bg-grab-light text-lg text-grab-dark">‹</button>
            )}
            <h2 className="flex-1 text-[19px] font-bold">{t(Screen.title)}</h2>
            <span className="rounded-full bg-grab-light px-2.5 py-1 text-xs font-semibold text-grab-dark">{v?.driver.name ?? '…'}</span>
          </div>
          <div className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 pb-4">
            <ErrorNote error={act.error ?? live.error} />
            {props ? <Screen.render {...props} /> : <div className="py-20 text-center text-mut">{t('Loading…')}</div>}
          </div>
          {toast && (
            <div role="status" className="pop absolute inset-x-4 bottom-20 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg">{toast}</div>
          )}
          <nav className="grid shrink-0 grid-cols-5 border-t border-line bg-white" aria-label="App tabs">
            {NAV.map((n) => {
              const on = n.id === cur || (n.id === 'savings' && ['trial', 'offers', 'switch', 'pay', 'own', 'plans'].includes(cur));
              return (
                <button key={n.id} onClick={() => setScreen(n.id)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', on ? 'text-grab' : 'text-mut')}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={n.icon} /></svg>
                  {t(n.label)}
                </button>
              );
            })}
          </nav>
        </div>
        <p className="mt-3 text-xs text-mut">{t('Sample data · estimates from Sokha’s trips · prices before interest')}</p>
      </section>
    </div>
  );
}
