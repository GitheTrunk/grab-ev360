import { useEffect, useState } from 'react';
import { api, type Catalog, type DriverView } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { cx, ErrorNote } from '../ui';
import { SCREENS, type ScreenId, type ScreenProps } from './screens';
import Help from './help';
import Settings from './settings';

const GROUPS: { title: string; ids: ScreenId[] }[] = [
  { title: 'Pre-journey', ids: ['home', 'savings', 'trial', 'offers', 'switch'] },
  { title: 'Experience', ids: ['pay', 'charge', 'service', 'plans'] },
  { title: 'Post-experience', ids: ['own'] },
  { title: 'Marketplace', ids: ['market'] },
];

const NAV: { id: ScreenId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'savings', label: 'EV360' },
  { id: 'charge', label: 'Charge' },
  { id: 'market', label: 'Used EVs' },
  { id: 'service', label: 'Service' },
];

type Overlay = 'settings' | 'help' | null;
const OVERLAYS: Overlay[] = ['settings', 'help'];
/** Answered support replies the driver hasn't seen: shown as a dot on the help icon. */
const v0Open = (v: DriverView | null) => v?.support?.tickets.filter((x) => x.status === 'answered').length ?? 0;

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
  const overlayFromHash = (): Overlay => (OVERLAYS.includes(window.location.hash.slice(1) as Overlay) ? (window.location.hash.slice(1) as Overlay) : null);
  const [overlay, setOverlay] = useState<Overlay>(overlayFromHash);
  const settings = overlay !== null;
  const setScreen = (s: ScreenId) => {
    setOverlay(null);
    setScreenState(s);
    window.history.replaceState(null, '', `#${s}`);
  };
  const open = (o: Exclude<Overlay, null>) => {
    setOverlay(o);
    window.history.replaceState(null, '', `#${o}`);
  };
  useEffect(() => {
    const on = () => {
      const o = overlayFromHash();
      if (o) return setOverlay(o);
      const h = fromHash();
      if (h) { setOverlay(null); setScreenState(h); }
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (live.data && !screen) {
      if (settings) setScreenState(startScreen(live.data));
      else setScreen(startScreen(live.data));
    }
  }, [live.data, screen, settings]);
  const openCount = v0Open(live.data);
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
                          !settings && cur === id ? 'border-grab ring-1 ring-grab' : 'border-line hover:border-grab/50',
                        )}
                      >
                        {s.sticker ? (
                          <img src={`/stickers/${s.sticker}.png`} alt="" className="h-10 w-14 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="grid h-10 w-14 shrink-0 place-items-center">
                            <b className="grid h-7 w-7 place-items-center rounded-full bg-[#00B14F] text-xs text-white">{n}</b>
                          </span>
                        )}
                        <span className="leading-tight">
                          <span className="mr-1 text-xs font-bold text-grab-dark">{n}.</span>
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
          <div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-mut">{t('Anytime')}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['help', 'settings'] as const).map((o) => (
                <button
                  key={o}
                  onClick={() => open(o)}
                  className={cx('min-h-11 rounded-xl border bg-white px-3 py-2 text-left text-sm', overlay === o ? 'border-grab ring-1 ring-grab' : 'border-line hover:border-grab/50')}
                >
                  {t(o === 'help' ? 'Help & support' : 'Settings')}
                </button>
              ))}
            </div>
          </div>
        </nav>
      </aside>

      <section className="grid justify-items-center">
        <div className="relative flex h-[800px] w-[390px] max-w-full flex-col overflow-hidden rounded-[44px] border-[10px] border-[#111] bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.35)]">
          <div className="flex h-8 shrink-0 items-center justify-between px-6 text-xs font-semibold">
            <span>9:41</span>
            <span className="h-5 w-24 rounded-full bg-[#111]" />
            <span>5G</span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-3 pt-1">
            {(cur !== 'home' || settings) && (
              <button onClick={() => setScreen(settings ? cur : 'home')} aria-label={t(settings ? 'Back' : 'Back to home')} className="rounded-full bg-grab-light px-3 py-1.5 text-sm font-semibold text-grab-dark">{t('Back')}</button>
            )}
            <span className="flex-1" />
            <button
              onClick={overlay === 'help' ? () => setScreen(cur) : () => open('help')}
              aria-label={t('Help & support')}
              aria-pressed={overlay === 'help'}
              className={cx('flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold', overlay === 'help' ? 'bg-grab text-white' : 'bg-paper text-ink hover:bg-grab-light')}
            >
              {t('Help')}
              {openCount > 0 && overlay !== 'help' && <span className="rounded-full bg-alert px-1.5 text-[11px] leading-4 text-white">{openCount}</span>}
            </button>
            <button
              onClick={overlay === 'settings' ? () => setScreen(cur) : () => open('settings')}
              aria-label={t('Settings')}
              aria-pressed={overlay === 'settings'}
              className={cx('rounded-full px-3 py-1.5 text-sm font-semibold', overlay === 'settings' ? 'bg-grab text-white' : 'bg-paper text-ink hover:bg-grab-light')}
            >
              {t('Settings')}
            </button>
            <h2 className="w-full text-[20px] font-bold leading-tight">{t(overlay === 'settings' ? 'Settings' : overlay === 'help' ? 'Help' : Screen.title)}</h2>
          </div>
          <div className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 pb-4">
            <ErrorNote error={act.error ?? live.error} />
            {props ? (overlay === 'settings' ? <Settings {...props} /> : overlay === 'help' ? <Help {...props} /> : <Screen.render {...props} />) : <div className="py-20 text-center text-mut">{t('Loading…')}</div>}
          </div>
          {toast && (
            <div role="status" className="pop absolute inset-x-4 bottom-20 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg">{toast}</div>
          )}
          <nav className="grid shrink-0 grid-cols-5 border-t border-line bg-white" aria-label="App tabs">
            {NAV.map((n) => {
              const on = !settings && (n.id === cur || (n.id === 'savings' && ['trial', 'offers', 'switch', 'pay', 'own', 'plans'].includes(cur)));
              return (
                <button key={n.id} onClick={() => setScreen(n.id)} aria-current={on ? 'page' : undefined} className={cx('relative px-1 pb-3 pt-3 text-[12px] font-semibold leading-tight', on ? 'text-grab' : 'text-mut')}>
                  {t(n.label)}
                  <span className={cx('absolute inset-x-3 bottom-1.5 h-[3px] rounded-full', on ? 'bg-grab' : 'bg-transparent')} />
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
