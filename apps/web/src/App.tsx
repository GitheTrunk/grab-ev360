import { Navigate, Route, Routes } from 'react-router-dom';
import DealerPortal from './dealer/DealerPortal';
import DriverApp from './driver/DriverApp';
import ErrorBoundary from './ErrorBoundary';
import { useLang } from './i18n';
import StaffDashboard from './staff/StaffDashboard';
import { cx } from './ui';

export default function App() {
  const { lang, setLang } = useLang();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2.5">
          <span className="flex items-center gap-2 text-lg font-bold"><img src="/favicon.svg" alt="" width={28} height={28} />EV360</span>
          <div className="flex rounded-lg border border-line p-0.5 text-sm font-semibold" role="group" aria-label="Language / ភាសា">
            {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setLang(id)} aria-pressed={lang === id} className={cx('rounded-md px-2.5 py-1.5', lang === id ? 'bg-brand text-white' : 'text-mut hover:text-ink')}>{label}</button>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4">
        <ErrorBoundary>
          <Routes>
            <Route path="/driver" element={<DriverApp />} />
            <Route path="/dealer" element={<DealerPortal />} />
            <Route path="/staff" element={<StaffDashboard />} />
            <Route path="*" element={<Navigate to="/driver" replace />} />
          </Routes>
        </ErrorBoundary>
      </main>
    </div>
  );
}
