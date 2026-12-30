import { useState, type ReactNode } from 'react';
import { api } from './api';
import { useAction } from './hooks';
import { useT } from './i18n';
import { Button, ErrorNote } from './ui';
import { useWorkToken, work, type WorkRole } from './work';

const field = 'mt-1 min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand focus:ring-1 focus:ring-brand';

function SignIn({ role }: { role: WorkRole }) {
  const t = useT();
  const act = useAction();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const dealer = role === 'dealer';
  return (
    <form
      className="mx-auto mt-[8vh] max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-[0_6px_24px_rgba(0,51,42,.10)]"
      onSubmit={async (e) => {
        e.preventDefault();
        const done = await act.run(() => api.signIn({ role, code, password }));
        if (done) work.set(role, done.token); // a wrong password stays, so "Show" can tell what went wrong
      }}
    >
      <img src="/favicon.svg" alt="" className="size-12" />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t(dealer ? 'Dealer sign-in' : 'EV360 admin sign-in')}</h1>
        <p className="mt-1 text-mut">{t(dealer ? 'Use the code and password the EV360 admin gave you.' : 'Use the admin password of your team.')}</p>
      </div>
      {dealer && (
        <label className="block text-sm font-medium">{t('Dealer code')}
          <input className={field} required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
      )}
      <div>
        <label htmlFor="password" className="block text-sm font-medium">{t('Password')}</label>
        <div className="relative">
          <input id="password" className={`${field} pr-20`} type={shown ? 'text' : 'password'} required autoFocus={!dealer} autoComplete="current-password" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="absolute bottom-0 right-0 min-h-12 rounded-xl px-4 text-sm font-semibold text-brand" aria-label={t(shown ? 'Hide password' : 'Show password')} onClick={() => setShown(!shown)}>{t(shown ? 'Hide' : 'Show')}</button>
        </div>
      </div>
      <ErrorNote error={act.error && (act.error === 'Wrong code or password' ? t(dealer ? 'Wrong code or password' : 'Wrong password') : act.error.startsWith('Too many') ? t('Too many tries. Wait a minute and try again.') : act.error.startsWith('The admin password is not set up') ? t('The admin password is not set up. Set STAFF_PASSWORD on the server, at least 12 characters.') : t(act.error))} />
      <Button className="min-h-12" disabled={act.busy}>{t('Sign in')}</Button>
      {import.meta.env.DEV && <p className="rounded-xl bg-paper p-3 text-xs text-mut">{t(dealer ? 'Only on this computer: code dlr_test_a, dlr_test_b or dlr_test_c, password demo.' : 'Only on this computer: password demo.')}</p>}
    </form>
  );
}

/** Shows the page only to someone signed in for it. When the API ends the session, the sign-in form comes back by itself. */
export function SignedIn({ role, children }: { role: WorkRole; children: ReactNode }) {
  return useWorkToken(role) ? <>{children}</> : <SignIn role={role} />;
}
