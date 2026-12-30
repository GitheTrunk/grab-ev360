import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import DealerPortal from './dealer/DealerPortal';
import DriverApp from './driver/DriverApp';
import ErrorBoundary from './ErrorBoundary';
import HostApp from './host/HostApp';
import { useLang, useT } from './i18n';
import { SignedIn } from './SignIn';
import StaffDashboard from './staff/StaffDashboard';
import { cx } from './ui';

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
          <div className="flex rounded-lg border border-line p-0.5 text-sm font-semibold" role="group" aria-label="Language / ភាសា">
            {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setLang(id)} aria-pressed={lang === id} className={cx('rounded-md px-2.5 py-1.5', lang === id ? 'bg-brand text-white' : 'text-mut hover:text-ink')}>{label}</button>
            ))}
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
