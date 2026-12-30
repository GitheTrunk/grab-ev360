import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import DealerPortal from './dealer/DealerPortal';
import DriverApp from './driver/DriverApp';
import ErrorBoundary from './ErrorBoundary';
import HostApp from './host/HostApp';
import { useLang, useT } from './i18n';
import { SignedIn } from './SignIn';
import StaffDashboard from './staff/StaffDashboard';
import { cx } from './ui';
import { useWorkToken, work, type WorkRole } from './work';

/** In the top bar, away from the buttons of the work itself. On a phone only the icon fits. */
function SignOut({ role }: { role: WorkRole }) {
  const t = useT();
  if (!useWorkToken(role)) return null;
  return (
    <button onClick={() => work.set(role, null)} aria-label={t('Sign out')} title={t('Sign out')} className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-mut hover:bg-paper hover:text-ink">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" /></svg>
      <span className="hidden sm:inline">{t('Sign out')}</span>
    </button>
  );
}

export default function App() {
  const { lang, setLang } = useLang();
  const t = useT();
  const path = useLocation().pathname;
  const phone = path.startsWith('/driver') || path.startsWith('/app'); // these bring their own app header
  return (
    <div className="min-h-screen">
      {!phone && <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2.5">
          <img src="/logo.svg" alt="Grab EV360" className="h-8" />
          <div className="flex items-center gap-1.5">
          <div className="flex rounded-lg border border-line p-0.5 text-sm font-semibold" role="group" aria-label="Language / ភាសា">
            {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setLang(id)} aria-pressed={lang === id} className={cx('rounded-md px-2.5 py-1.5', lang === id ? 'bg-brand text-white' : 'text-mut hover:text-ink')}>{label}</button>
            ))}
          </div>
          {path.startsWith('/dealer') && <SignOut role="dealer" />}
          {path.startsWith('/admin') && <SignOut role="staff" />}
          </div>
        </div>
      </header>}
      <main className={phone ? '' : 'mx-auto max-w-5xl px-4 py-4'}>
        <ErrorBoundary>
          <Routes>
            <Route path="/app" element={<HostApp />} />
            <Route path="/driver" element={<DriverApp />} />
            <Route path="/dealer" element={<SignedIn role="dealer"><DealerPortal /></SignedIn>} />
            <Route path="/admin" element={<SignedIn role="staff"><StaffDashboard /></SignedIn>} />
            <Route path="/staff" element={<Navigate to="/admin" replace />} /> {/* the old address */}
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </ErrorBoundary>
        {!phone && <p className="mt-6 text-center text-xs text-mut">{t('Team concept for Grab × DICHI Techpreneur 2.0. Not an official Grab product.')}</p>}
      </main>
    </div>
  );
}
