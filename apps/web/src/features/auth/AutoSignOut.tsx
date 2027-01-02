import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { api } from '@/api';
import { useT } from '@/app/providers/Language';
import { ConfirmDialog } from '@/components/ui/alert';
import { preferences, readLocal, writeLocal } from '@/services/preferences';
import { writeSession } from '@/services/sessionStorage';
import { work, type WorkRole } from '@/work';

/** The person gets this many seconds to stay. */
const WARNING = 60;
const USED = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const usedKey = (role: WorkRole) => 'ev360-used-' + role;
export const idleKey = (role: WorkRole) => 'ev360-idle-' + role;

/** Ends the session on the server and in this tab. A server that does not answer must not keep the page open. */
export function signOut(role: WorkRole) {
  void api.signOut(role).catch(() => undefined);
  work.set(role, null);
}
/** A new sign-in starts a new count. */
export const markUsed = (role: WorkRole) => writeLocal(usedKey(role), String(Date.now()));

/** Logs out after some minutes without use. All tabs of the browser share the count, so work in one tab keeps the others open. */
export function AutoSignOut({ role, children }: { role: WorkRole; children: ReactNode }) {
  const t = useT();
  const [left, setLeft] = useState<number | null>(null);
  const warned = left !== null;
  // Before the first paint, so a page that waited too long never shows its data again.
  useLayoutEffect(() => {
    const last = () => Number(readLocal(usedKey(role))) || 0;
    if (!last()) markUsed(role);
    const check = () => {
      if (!work.token(role)) return;
      const { minutes } = preferences(role);
      const seconds = Math.ceil((last() + minutes * 60_000 - Date.now()) / 1000);
      if (seconds <= 0) {
        writeSession(idleKey(role), String(minutes));
        signOut(role);
      } else setLeft(seconds <= WARNING ? seconds : null);
    };
    check();
    const timer = setInterval(check, 1000);
    // A computer that wakes up checks at once.
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, [role]);
  useEffect(() => {
    // While the question is open only its button counts. A mouse that moves by itself does not keep the page open.
    if (warned) return;
    let before = 0;
    const used = () => { const now = Date.now(); if (now - before > 1000) { before = now; markUsed(role); } };
    for (const name of USED) window.addEventListener(name, used, { passive: true, capture: true });
    return () => { for (const name of USED) window.removeEventListener(name, used, { capture: true }); };
  }, [role, warned]);
  const stay = () => { markUsed(role); setLeft(null); };
  return (
    <>
      {children}
      {warned && <ConfirmDialog open onOpenChange={stay} title={t('Are you still here?')} text={t('You log out in {n} seconds, to keep this account safe.', { n: left })} confirm={t('Stay signed in')} cancel={t('Log out')} onCancel={() => signOut(role)} onConfirm={stay} />}
    </>
  );
}
