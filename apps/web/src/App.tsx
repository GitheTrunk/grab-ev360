import { useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { api } from './api';
import { useLive } from './hooks';
import { useLang, useT } from './i18n';
import { cx } from './ui';
import DriverApp from './driver/DriverApp';
import DealerPortal from './dealer/DealerPortal';
import GrabDashboard from './grab/GrabDashboard';
import DemoGuide from './DemoGuide';
import ErrorBoundary from './ErrorBoundary';

const ROLES = [
  { to: '/driver', label: 'Driver', sub: 'Sokha’s Grab app' },
  { to: '/dealer', label: 'EV dealer', sub: 'Dealer portal' },
  { to: '/grab', label: 'Grab', sub: 'Ops dashboard' },
];

export default function App() {
  const t = useT();
  const { lang, setLang } = useLang();
  const health = useLive(() => api.health(), [], 15000);
  const [resetting, setResetting] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [guide, setGuide] = useState(true);

  async function reset() {
    setResetting(true);
    try {
      await api.reset();
      setResetKey((k) => k + 1);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2 pr-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-grab text-white">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>
            </span>
            <div className="leading-tight">
              <div className="font-bold">Grab EV360</div>
              <div className="text-xs text-mut">{t('Showcase · no login')}</div>
            </div>
          </div>
          <nav className="flex flex-1 gap-1 rounded-xl bg-paper p-1" aria-label={t('View as')}>
            {ROLES.map((r) => (
              <NavLink
                key={r.to}
                to={r.to}
                className={({ isActive }) =>
                  cx('flex-1 rounded-lg px-3 py-1.5 text-center text-sm leading-tight transition', isActive ? 'bg-white font-semibold shadow-sm' : 'text-mut hover:text-ink')
                }
              >
                <div>{t(r.label)}</div>
                <div className="hidden text-[11px] font-normal text-mut sm:block">{t(r.sub)}</div>
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-line p-0.5 text-sm font-semibold" role="group" aria-label="Language / ភាសា">
              <button onClick={() => setLang('en')} aria-pressed={lang === 'en'} className={cx('rounded-md px-2.5 py-1.5', lang === 'en' ? 'bg-grab text-white' : 'text-mut hover:text-ink')}>EN</button>
              <button onClick={() => setLang('km')} aria-pressed={lang === 'km'} className={cx('rounded-md px-2.5 py-1.5', lang === 'km' ? 'bg-grab text-white' : 'text-mut hover:text-ink')}>ខ្មែរ</button>
            </div>
            <button onClick={() => setGuide((g) => !g)} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:bg-paper">
              {guide ? t('Hide demo story') : t('Show demo story')}
            </button>
            <button onClick={reset} disabled={resetting} className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-black">
              {resetting ? t('Resetting…') : t('Reset demo')}
            </button>
          </div>
        </div>
        {health.error && (
          <div className="bg-[#fde8e2] px-4 py-1.5 text-center text-sm text-alert">{t('Can’t reach the API:')} {t(health.error)}</div>
        )}
      </header>

      {guide && !health.error && <ErrorBoundary><DemoGuide onClose={() => setGuide(false)} /></ErrorBoundary>}

      <main key={resetKey} className="mx-auto max-w-7xl px-4 py-6">
        <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Navigate to="/driver" replace />} />
          <Route path="/driver" element={<DriverApp />} />
          <Route path="/dealer" element={<DealerPortal />} />
          <Route path="/grab" element={<GrabDashboard />} />
          <Route path="*" element={<Navigate to="/driver" replace />} />
        </Routes>
        </ErrorBoundary>
      </main>

      <footer className="pb-8 text-center text-xs text-mut">
        Grab EV360 · Techpreneur 2.0 × Grab · {t('Sample data and illustrative prices')} · {t('Data store')}: {health.data?.store ?? '…'}
      </footer>
    </div>
  );
}
