import { useState } from 'react';
import { api, type StaffView } from '../api';
import { useAction } from '../hooks';
import { useT } from '../i18n';
import { Button, Card, ErrorNote, Tag, TYPE_NAME } from '../ui';

/** Who can sign in as a dealer. A new password is shown once, here, to pass on. */
export function Dealers({ dealers, onDone }: { dealers: StaffView['dealers']; onDone: (v: StaffView) => void }) {
  const t = useT();
  const act = useAction();
  const [sure, setSure] = useState<string | null>(null); // both buttons sign the dealer out, so they ask again
  const [made, setMade] = useState<{ code: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <Card>
      <b>{t('Dealer sign-in')}</b>
      <p className="text-sm text-mut">{t('Make a password and give it to the dealer. A new one replaces the old one and signs them out.')}</p>
      <ErrorNote error={act.error && t(act.error)} />
      {dealers.map((d) => (
        <div key={d.id} className="mt-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-52">
              <b>{d.name}</b> <Tag tone={d.access === 'on' ? 'green' : d.access === 'blocked' ? 'red' : 'grey'}>{t(d.access === 'on' ? 'Can sign in' : d.access === 'blocked' ? 'Blocked' : 'No password yet')}</Tag>
              <div className="text-sm text-mut">{d.area} · {d.types.map((x) => t(TYPE_NAME[x])).join(', ')}</div>
            </div>
            {sure === d.id ? (
              <>
                <Button className="w-auto" disabled={act.busy} onClick={async () => { const r = await act.run(() => api.newDealerPassword(d.id)); if (r) { onDone(r.staff); setMade(r); setCopied(false); setSure(null); } }}>{t('Make the password')}</Button>
                {d.access !== 'blocked' && <Button variant="danger" className="w-auto" disabled={act.busy} onClick={async () => { const next = await act.run(() => api.blockDealer(d.id)); if (next) { onDone(next); setMade(null); setSure(null); } }}>{t('Block sign-in')}</Button>}
                <Button variant="white" className="w-auto" onClick={() => setSure(null)}>{t('Cancel')}</Button>
              </>
            ) : <Button variant="ghost" className="w-auto" onClick={() => { setSure(d.id); setMade(null); }}>{t(d.access === 'none' ? 'New password' : 'Change access')}</Button>}
          </div>
          {made?.code === d.id && (
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-brand-light p-4">
              <div><div className="text-xs text-mut">{t('Dealer code')}</div><b className="font-mono">{made.code}</b></div>
              <div><div className="text-xs text-mut">{t('Password')}</div><b className="font-mono text-lg">{made.password}</b></div>
              <Button variant="white" className="w-auto" onClick={async () => { try { await navigator.clipboard.writeText(`${made.code}\n${made.password}`); setCopied(true); } catch { /* the text is on screen */ } }}>{t(copied ? 'Copied' : 'Copy')}</Button>
              <p className="basis-full text-sm text-brand-dark">{t('Shown only now. Pass it on before you leave this page.')}</p>
            </div>
          )}
        </div>
      ))}
    </Card>
  );
}
