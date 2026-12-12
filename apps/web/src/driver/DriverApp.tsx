import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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

const NAV: { id: ScreenId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'M3 11l9-7 9 7v9h-6v-6H9v6H3z' },
  { id: 'savings', label: 'EV360', icon: 'M13 2L4 14h7l-1 8 9-12h-7z' },
  { id: 'charge', label: 'Charge', icon: 'M7 2h8v4h2v14H5V6h2zm2 6v5h2l-1 5 4-7h-2l1-3z' },
  { id: 'market', label: 'Used EVs', icon: 'M10 3H3v7l11 11 7-7zM7.5 9A1.5 1.5 0 107.5 6a1.5 1.5 0 000 3z' },
  { id: 'service', label: 'Service', icon: 'M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z' },
];

type Overlay = 'settings' | 'help' | null;

const PHONE_W = 390;
const PHONE_H = 800;
/** Scales the phone down so the whole phone fits the space it is given (never above 100%). */
function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const wide = window.matchMedia('(min-width: 1024px)').matches;
      const h = el.clientHeight - 22; // room for the note under the phone
      const w = el.clientWidth;
      setScale(wide ? Math.max(0.55, Math.min(1, h / PHONE_H, w / PHONE_W)) : Math.min(1, w / PHONE_W));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, scale };
}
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

  const fitBox = useFitScale();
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
            const finished = next.missions?.find((m) => m.done && !v.missions?.some((o) => o.id === m.id && o.done));
            live.setData(next);
            if (finished) setToast(t('Mission complete: {title} · +{n} GrabCoins', { title: finished.title, n: finished.coins }));
            else if (msg) setToast(msg);
            if (then) setScreen(then);
          }
        },
      }
    : null;

  return (
    <div className="grid items-start gap-6 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="scroll-thin space-y-3 lg:h-full lg:overflow-y-auto lg:pr-2">
        <div>
          <h1 className="text-xl font-bold leading-tight">{t('Sokha’s Grab Driver app')}</h1>
          <p className="mt-0.5 text-sm text-mut">{t('The EV360 tab, end to end. Every button writes to the live API, so the dealer and Grab views update too.')}</p>
        </div>
        <nav className="grid gap-x-3 gap-y-2 xl:grid-cols-2" aria-label="Lifecycle steps">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-mut">{t(g.title)}</div>
              <ul className="grid gap-1">
                {g.ids.map((id) => {
                  const s = SCREENS[id];
                  const n = Object.keys(SCREENS).indexOf(id) + 1;
                  return (
                    <li key={id}>
                      <button
                        onClick={() => setScreen(id)}
                        className={cx(
                          'flex w-full items-center gap-2 rounded-xl border bg-white px-2 py-1.5 text-left text-sm',
                          !settings && cur === id ? 'border-grab ring-1 ring-grab' : 'border-line hover:border-grab/50',
                        )}
                      >
                        {s.sticker ? (
                          <img src={`/stickers/${s.sticker}.png`} alt="" className="h-10 w-10 shrink-0 rounded-lg object-contain" />
                        ) : (
                          <span className="grid h-10 w-10 shrink-0 place-items-center">
                            <b className="grid h-7 w-7 place-items-center rounded-full bg-[#00B14F] text-xs text-white">{n}</b>
                          </span>
                        )}
                        <span className="leading-tight">
                          <span className="mr-1 text-xs font-bold text-grab-dark">{n}.</span>
                          {t(s.step)}
                          <small className="block truncate text-[11px] text-mut">{t(s.hint)}</small>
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
                  className={cx('min-h-10 rounded-xl border bg-white px-3 py-1.5 text-left text-sm', overlay === o ? 'border-grab ring-1 ring-grab' : 'border-line hover:border-grab/50')}
                >
                  {t(o === 'help' ? 'Help & support' : 'Settings')}
                </button>
              ))}
            </div>
          </div>
        </nav>
      </aside>

      <section ref={fitBox.ref} className="flex w-full flex-col items-center lg:h-full lg:min-h-0">
        <div style={{ width: PHONE_W * fitBox.scale, height: PHONE_H * fitBox.scale }} className="shrink-0">
        <div style={{ transform: `scale(${fitBox.scale})`, transformOrigin: 'top left' }} className="relative flex h-[800px] w-[390px] flex-col overflow-hidden rounded-[44px] border-[10px] border-[#111] bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,.35)]">
          <div className="flex h-8 shrink-0 items-center justify-between px-6 text-xs font-semibold">
            <span>9:41</span>
            <span className="h-5 w-24 rounded-full bg-[#111]" />
            <span>5G ▮▮▮</span>
          </div>
          <div className="flex shrink-0 items-center gap-2.5 px-4 pb-3 pt-1">
            {(cur !== 'home' || settings) && (
              <button onClick={() => setScreen(settings ? cur : 'home')} aria-label={t(settings ? 'Back' : 'Back to home')} className="grid h-9 w-9 place-items-center rounded-full bg-grab-light text-lg text-grab-dark">‹</button>
            )}
            <h2 className="flex-1 text-[19px] font-bold">{t(overlay === 'settings' ? 'Settings' : overlay === 'help' ? 'Help' : Screen.title)}</h2>
            <span className="rounded-full bg-grab-light px-2.5 py-1 text-xs font-semibold text-grab-dark">{v?.driver.name ?? '…'}</span>
            <button
              onClick={overlay === 'help' ? () => setScreen(cur) : () => open('help')}
              aria-label={t('Help & support')}
              aria-pressed={overlay === 'help'}
              className={cx('relative grid h-9 w-9 place-items-center rounded-full', overlay === 'help' ? 'bg-grab text-white' : 'bg-paper text-ink hover:bg-grab-light')}
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M12 2a9 9 0 00-9 9v6a3 3 0 003 3h2v-7H5v-2a7 7 0 0114 0v2h-3v7h3v1h-6v2h6a2 2 0 002-2v-9a9 9 0 00-9-9z" /></svg>
              {openCount > 0 && overlay !== 'help' && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-alert" />}
            </button>
            <button
              onClick={overlay === 'settings' ? () => setScreen(cur) : () => open('settings')}
              aria-label={t('Settings')}
              aria-pressed={overlay === 'settings'}
              className={cx('grid h-9 w-9 place-items-center rounded-full', overlay === 'settings' ? 'bg-grab text-white' : 'bg-paper text-ink hover:bg-grab-light')}
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.49.49 0 00-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61zM12 15.6a3.6 3.6 0 110-7.2 3.6 3.6 0 010 7.2z" /></svg>
            </button>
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
                <button key={n.id} onClick={() => setScreen(n.id)} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold', on ? 'text-grab' : 'text-mut')}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={n.icon} /></svg>
                  {t(n.label)}
                </button>
              );
            })}
          </nav>
        </div>
        </div>
        <p className="mt-1.5 text-[11px] text-mut">{t('Sample data · estimates from Sokha’s trips · prices before interest')}</p>
      </section>
    </div>
  );
}
