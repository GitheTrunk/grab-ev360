import { useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useDemoMode } from '@/app/providers/AuthMode';
import { session, useDriverSession } from '@/host/bridge';
import { api } from '@/api';
import { AutoSignOut, idleKey, markUsed } from '@/features/auth/AutoSignOut';
import { Logo } from '@/components/ui/logo';
import { Notice } from '@/components/ui/notice';
import { ThemeSwitch } from '@/components/ui/theme-switch';
import { useSessionValue, writeSession } from '@/services/sessionStorage';
import { useAction } from '@/hooks/useAction';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { LanguageMenu, LanguageToggle } from '@/components/ui/language-switch';
import { cn } from '@/lib/utils';
import { useWorkToken, work, type WorkRole } from '@/work';

/** What each portal is for, and who to ask for an account. */
const ABOUT: Record<WorkRole, { text: string; help: string; photo: string }> = {
  admin: { text: 'Approve repayment plans, and look after dealers and accounts.', help: 'Only EV360 staff can sign in here. The project owner makes the accounts.', photo: art.ev['3W'] },
  dealer: { text: 'Trade-ins, visits, your EVs and your repayment plans.', help: 'EV360 staff make the dealer accounts. Ask them if you cannot sign in.', photo: art.ev['4W'] },
};

function SignIn({ role }: { role: WorkRole | 'driver' }) {
  const go = useNavigate();
  const demo = useDemoMode();
  const t = useT();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const dealer = role === 'dealer';
  const act = useAction((message) => message === 'Wrong code or password' && demo && role === 'admin' ? 'Wrong password'
    : message.startsWith('Too many') ? 'Too many tries. Wait a minute and try again.'
    : message === 'Forbidden resource' ? 'Forbidden' : message);
  return (
    <form
      className={cn('mx-auto flex w-full max-w-100 flex-col gap-5', role === 'driver' && 'px-5 py-6')}
      onSubmit={async (e) => {
        e.preventDefault();
        const done = await act.run(() => api.signIn({ role, code: code.trim(), password }));
        if (!done) {
          setPassword('');
        } else if (role === 'driver') {
          // Only the team page of this computer needs to know who is in.
          const who = code.trim().toLowerCase();
          session.start(done.token, demo ? (who.startsWith('drv_test_') ? who : 'drv_test_' + who) : null);
          go('/driver', { replace: true });
        } else {
          writeSession(idleKey(role), null);
          markUsed(role);
          work.set(role, done.token);
        }
      }}
    >
      <Logo className="h-auto w-64 self-start" />
      <div className="flex flex-col gap-2">
        <h1 className="type-display">{role === 'driver' ? t('Driver sign-in') : t(dealer ? 'Dealer sign-in' : 'Admin sign-in')}</h1>
        <p className="type-body-large text-text-2">{t(role === 'driver' ? 'See your repayment plan, then change to an electric vehicle.' : ABOUT[role].text)}</p>
      </div>
      {(!demo || role !== 'admin') && (
        <Field label={t(!demo ? 'Email address' : dealer ? 'Dealer code' : 'Driver code')}>
          {(control) => <Input {...control} type={demo ? 'text' : 'email'} required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}
        </Field>
      )}
      <Field label={t('Password')}>
        {(control) => <Input {...control} type="password" required autoFocus={demo && role === 'admin'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      <Button type="submit" busy={act.busy}>{t('Sign in')}</Button>
    </form>
  );
}

/** The Figma portal sign-in: the form on the left, a picture on the right from 1024 px. */
function PortalSignIn({ role }: { role: WorkRole }) {
  const t = useT();
  const idle = useSessionValue(idleKey(role));
  return (
    <div className="grid min-h-dvh bg-surface lg:grid-cols-[minmax(0,35rem)_minmax(0,1fr)]">
      <main className="flex flex-col gap-8 px-5 py-4 md:px-20 md:py-6">
        <div className="flex items-center justify-end gap-3"><ThemeSwitch /><LanguageMenu /></div>
        <div className="my-auto flex flex-col gap-6">
          {idle && <div className="mx-auto w-full max-w-100"><Notice>{t('You were logged out because nobody used the page for {n} minutes.', { n: idle })}</Notice></div>}
          <SignIn role={role} />
          <p className="type-body mx-auto w-full max-w-100 text-text-2">{t(ABOUT[role].help)}</p>
        </div>
        <p className="type-caption mx-auto w-full max-w-100 text-text-2">{t('Not an official Grab product.')}</p>
      </main>
      <div aria-hidden className="hidden items-center bg-primary-soft p-12 lg:flex"><img src={ABOUT[role].photo} alt="" className="max-h-[70dvh] w-full rounded-card object-cover" /></div>
    </div>
  );
}

export function DriverSignIn() {
  const t = useT();
  if (useDriverSession()) return <Navigate to="/driver" replace />;
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-surface">
      <div className="relative"><img src={art.ev['3W']} alt="" className="h-52 w-full bg-mint object-cover" /><LanguageToggle className="absolute top-3 right-4 rounded-full bg-surface px-3" /></div>
      <main className="flex flex-1 flex-col">
        <SignIn role="driver" />
        <p className="type-body px-5 text-text-2">{t('EV360 staff make your account. Ask your dealer if you cannot sign in.')}</p>
        <p className="type-caption px-5 pt-3 text-text-2">{t('EV360 uses your vehicle, trips and earnings to find your EV and plan. Dealers see your name only after you accept an offer.')}</p>
        <p className="type-caption mt-auto px-5 py-6 text-center text-text-2">{t('Not an official Grab product.')}</p>
      </main>
    </div>
  );
}

/** Shows the page only to someone signed in for it. When the API ends the session, the sign-in form comes back by itself. */
export function SignedIn({ role, children }: { role: WorkRole; children: ReactNode }) {
  return useWorkToken(role) ? <AutoSignOut role={role}>{children}</AutoSignOut> : <PortalSignIn role={role} />;
}
