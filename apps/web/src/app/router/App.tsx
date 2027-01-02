import { lazy, Suspense, useLayoutEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useMatch } from 'react-router-dom';
import { api, DATA_VERSION } from '@/api';
import { DemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { Alerts } from '@/components/ui/alert';
import ErrorBoundary from '@/components/common/ErrorBoundary';
import { LanguageToggle } from '@/components/ui/language-switch';
import { LoadState } from '@/components/ui/LoadState';
import { DriverSignIn, SignedIn } from '@/features/auth/SignIn';
import { showTheme } from '@/services/preferences';
import { useLive } from '@/hooks/useLive';

const HostApp = lazy(() => import('@/pages/driver/HostApp'));
const DemoStart = lazy(() => import('@/pages/driver/DemoStart'));
const DriverApp = lazy(() => import('@/pages/driver/DriverApp'));
const DealerPortal = lazy(() => import('@/pages/dealer/DealerPortal'));
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'));
const ComponentsPage = lazy(() => import('@/pages/components/ComponentsPage'));

export default function App() {
  const t = useT();
  const status = useLive(api.health, 0);
  const { pathname } = useLocation();
  useLayoutEffect(() => showTheme(pathname), [pathname]);
  const onAdmin = useMatch('/admin/*') !== null;
  const onDealer = useMatch('/dealer/*') !== null;
  if (!status.data) return <LoadState error={status.error} retry={status.refresh} />;
  const { demo } = status.data;
  const incompatible = demo && !import.meta.env.DEV;
  // After an update the local server may still be the old one. Its answers would break the new pages.
  const old = demo && !incompatible && status.data.version !== DATA_VERSION;
  if (old) return <LoadState error={'The server is still the old version. Run start-ev360.cmd again, then try again.'} retry={status.refresh} />;
  // A driver page and a portal page bring their own header and <main>.
  const whole = !incompatible && (pathname === '/driver' || (pathname === '/tools' && demo) || pathname === '/app' || (pathname === '/components' && demo) || onAdmin || onDealer);
  const Main = whole ? 'div' : 'main';
  return (
    <DemoMode.Provider value={demo}>
      <div className="min-h-dvh bg-bg">
        {!whole && <header className="flex justify-end px-4 pt-4"><LanguageToggle /></header>}
        <Main className={whole ? '' : 'mx-auto max-w-5xl px-4 pb-6'}>
          <ErrorBoundary key={pathname.split('/')[1]}>
            <Suspense fallback={<LoadState />}>
              {incompatible ? (
                <LoadState error={'This app cannot connect to a demo server.'} retry={status.refresh} />
              ) : (
                <Routes>
                  <Route path="/app" element={<DriverSignIn />} />
                  {/* For the team, on this computer only. The driver app has no link to it. */}
                  {demo && <Route path="/tools" element={<HostApp />} />}
                  <Route path="/driver" element={<DriverApp />} />
                  <Route path="/dealer/*" element={<SignedIn role="dealer"><DealerPortal /></SignedIn>} />
                  <Route path="/admin/*" element={<SignedIn role="admin"><AdminDashboard /></SignedIn>} />
                  {demo && <Route path="/demo" element={<DemoStart />} />}
                  {demo && <Route path="/components" element={<ComponentsPage />} />}
                  <Route path="/staff" element={<Navigate to="/admin" replace />} />
                  <Route path="*" element={<Navigate to="/app" replace />} />
                </Routes>
              )}
            </Suspense>
          </ErrorBoundary>
          {!whole && <p className="type-caption mt-6 text-center text-text-2">{t('Not an official Grab product.')}</p>}
        </Main>
        <Alerts />
      </div>
    </DemoMode.Provider>
  );
}
