import { useState } from 'react';
import { api, recordDate, type AdminView, type DealerKind } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { alert, ConfirmDialog } from '@/components/ui/alert';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { useAction } from '@/hooks/useAction';
import { AddAccount } from './AddAccount';
import { DealerForm, PAPERS, type NewDealer } from './DealerForm';

type Dealer = AdminView['dealers'][number];
interface Credentials { code: string; password: string }
const KIND: Record<DealerKind, string> = { dealer: 'Sells EVs', repair: 'Repairs EVs', both: 'Sells and repairs EVs' };

/** The only moment anyone can read a new password. */
function ShowOnce({ credentials: { code, password }, close }: { credentials: Credentials; close: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent closable={false}>
        <DialogTitle className="pr-0">{t('Dealer credentials')}</DialogTitle>
        <DialogDescription>{t('Shown only now. Pass it on before you leave this page.')}</DialogDescription>
        <dl className="rounded-card bg-mint p-4"><dt className="type-body">{t('Dealer code')}</dt><dd className="mb-4 font-mono type-body-strong break-all">{code}</dd><dt className="type-body">{t('Password')}</dt><dd className="font-mono type-h3 break-all">{password}</dd></dl>
        <Button block variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(code + '\n' + password); setCopied(true); } catch { setCopied(false); } }}>{t(copied ? 'Copied' : 'Copy')}</Button>
        <Button block onClick={close}>{t('Close')}</Button>
      </DialogContent>
    </Dialog>
  );
}

/** One dealer: the details staff wrote, and the sign-in. */
function DealerDialog({ dealer: d, close, onDone, addAccount }: { dealer: Dealer; close: () => void; onDone: (admin: AdminView, credentials?: Credentials) => void; addAccount: () => void }) {
  const t = useT();
  const demo = useDemoMode();
  const act = useAction();
  const [asking, setAsking] = useState(false);
  const blocked = d.access === 'blocked';
  const change = async (send: () => Promise<AdminView>, done: string) => { const next = await act.run(send); setAsking(false); if (next) { onDone(next); alert.success(done); } };
  if (asking) {
    return (
      <ConfirmDialog open danger busy={act.busy} onOpenChange={() => setAsking(false)} title={t('Block {name}?', { name: d.name })} confirm={t('Block sign-in')} onConfirm={() => void change(() => api.blockDealer(d.id), 'The dealer is blocked')}
        text={t('Nobody at this dealer can sign in, and drivers cannot accept its offers. Trade-ins that are already agreed stay on record. You can undo this.')} />
    );
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !act.busy) close(); }}>
      <DialogContent>
        <DialogTitle>{d.name}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2"><StatusBadge tone={blocked ? 'error' : 'success'}>{t(blocked ? 'Blocked' : 'Active')}</StatusBadge>{t(KIND[d.kind])}</DialogDescription>
        <SummaryList>
          <SummaryRow label={t('Vehicle types')} value={d.types.map((x) => t(TYPE_NAME[x])).join(', ')} />
          <SummaryRow label={t('Phone')} value={d.phone ?? '–'} />
          <SummaryRow label={t('Address')} value={d.address ?? d.area} />
          <SummaryRow label={t('Dealer code')} value={<span className="break-all">{d.id}</span>} />
        </SummaryList>
        <div className="flex flex-col gap-3">
          <h3 className="type-h3">{t('Papers checked')}</h3>
          {d.papers_checked_at ? <><CheckList items={PAPERS.map((paper) => ({ text: t(paper) }))} /><p className="type-caption text-text-2">{recordDate(d.papers_checked_at)}</p></> : <CheckList items={[{ ok: false, text: t('Not yet') }]} />}
        </div>
        {demo && !blocked && <><p className="type-body text-text-2">{t('Make a password and give it to the dealer. A new one replaces the old one and signs them out.')}</p><Button block variant="secondary" busy={act.busy} onClick={async () => { const made = await act.run(() => api.newDealerPassword(d.id)); if (made) onDone(made.admin, { code: made.code, password: made.password }); }}>{t('Make the password')}</Button></>}
        {!demo && !blocked && <Button block variant="secondary" onClick={addAccount}>{t('Add dealer account')}</Button>}
        {blocked ? <Button block busy={act.busy} onClick={() => void change(() => api.enableDealer(d.id), 'The dealer can sign in again')}>{t('Enable sign-in')}</Button>
          : <Button block variant="danger" disabled={act.busy} onClick={() => setAsking(true)}>{t('Block sign-in')}</Button>}
      </DialogContent>
    </Dialog>
  );
}

/** Staff add every dealer and repair shop by hand, after they check the papers. */
export function Dealers({ dealers, adding, onAdded, onDone }: { dealers: Dealer[]; adding: boolean; onAdded: () => void; onDone: (admin: AdminView) => void }) {
  const t = useT();
  const demo = useDemoMode();
  const act = useAction();
  const [openId, setOpen] = useState<string | null>(null);
  const [linking, setLinking] = useState<Dealer | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const open = dealers.find((d) => d.id === openId);
  const shown = dealers.filter((d) => (filter === 'all' || (d.access === 'blocked') === (filter === 'blocked')) && found(search, d.name, d.phone, d.address ?? d.area, d.id));
  async function add({ account, ...d }: NewDealer) {
    const made = await act.run(() => api.createDealer({ ...d, area: d.address.slice(0, 100), dealerRole: 'manager', papersChecked: true, ...(!demo && { email: account }) }));
    if (!made) return;
    onDone(made.admin);
    onAdded();
    alert.success(t('{name} can use the portal now.', { name: d.name }));
    if (made.password) setCredentials({ code: made.code, password: made.password });
  }
  return (
    <>
      {adding ? (
        <DealerForm busy={act.busy} needsAccount={!demo} onCancel={onAdded} onSubmit={(d) => void add(d)} />
      ) : (
        <>
        <TableTools search={search} onSearch={setSearch} placeholder={t('Search name, phone or address')} label={t('Status')} filter={filter} onFilter={setFilter}
          filters={[['all', t('All')], ['active', t('Active')], ['blocked', t('Blocked')]]} />
        <DataTable key={filter + search} label={t('EV dealers')} rows={shown} rowKey={(d) => d.id} onOpen={(d) => setOpen(d.id)} empty={<EmptyState title={t(dealers.length ? 'No matching dealers.' : 'No dealers yet')} />} columns={[
          { label: t('Name'), cell: (d) => d.name },
          { label: t('What they do'), cell: (d) => t(KIND[d.kind]) },
          { label: t('Vehicle types'), cell: (d) => d.types.map((x) => t(TYPE_NAME[x])).join(', ') },
          { label: t('Phone'), cell: (d) => d.phone ?? '–' },
          { label: t('Address'), cell: (d) => d.address ?? d.area },
          { label: t('Status'), cell: (d) => <StatusBadge tone={d.access === 'blocked' ? 'error' : 'success'}>{t(d.access === 'blocked' ? 'Blocked' : 'Active')}</StatusBadge> },
        ]} />
        </>
      )}
      {open && <DealerDialog dealer={open} close={() => setOpen(null)} addAccount={() => { setLinking(open); setOpen(null); }} onDone={(admin, made) => { onDone(admin); if (made) { setOpen(null); setCredentials(made); } }} />}
      {linking && <AddAccount dealer={linking} close={() => setLinking(null)} onDone={(made) => { onDone(made.admin); setLinking(null); alert.success(t('Dealer account added')); }} />}
      {credentials && <ShowOnce credentials={credentials} close={() => setCredentials(null)} />}
    </>
  );
}
