import { useState } from 'react';
import { api, type AdminUser, type AdminView, type DealerRole, type Role } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { alert } from '@/components/ui/alert';
import { DealerRoleField, roleLabel } from '@/features/dealers/DealerRole';
import { useAction } from '@/hooks/useAction';

type Action = 'status' | 'role';

function EditUser({ user, action, onDone, close }: { user: AdminUser; action: Action; onDone: (view: AdminView) => void; close: () => void }) {
  const t = useT();
  const act = useAction();
  const [role, setRole] = useState<DealerRole>(user.dealerRole ?? 'viewer');
  const changeRole = action === 'role';
  return (
    <Dialog open onOpenChange={() => { if (!act.busy) close(); }}>
      <DialogContent closable={false}>
        <form className="flex flex-col gap-4" onSubmit={async (event) => {
          event.preventDefault();
          if (user.role === 'admin' || (changeRole && user.role !== 'dealer')) return;
          const view = await act.run(() => api.updateUser(user.id, changeRole ? { dealerRole: role } : { active: !user.active }));
          if (view) onDone(view);
        }}>
          <DialogTitle className="pr-0">{changeRole ? t('Change role') : t(user.active ? 'Deactivate user' : 'Activate user')}</DialogTitle>
          <div><p className="type-body-strong">{user.name}</p><p className="type-caption break-all text-text-2">{user.id}</p></div>
          <DialogDescription>{changeRole ? t('Give the smallest role this person needs.') : t(user.active ? 'This account will lose access to EV360.' : 'This account will regain access within its assigned role.')}</DialogDescription>
          {changeRole && <DealerRoleField value={role} onChange={setRole} />}
          <Button block type="submit" variant={user.active && !changeRole ? 'destructive' : 'primary'} busy={act.busy} disabled={changeRole && role === user.dealerRole}>{t('Confirm')}</Button>
          <Button block variant="ghost" disabled={act.busy} onClick={close}>{t('Cancel')}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Everyone who can sign in. Nobody can make an admin here. */
export function Users({ users, onDone }: { users: AdminUser[]; onDone: (view: AdminView) => void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | Role>('all');
  const [editing, setEditing] = useState<{ user: AdminUser; action: Action }>();
  const roles: Record<Role, string> = { driver: t('Driver'), dealer: t('Dealer'), admin: t('Admin') };
  const shown = users.filter((u) => (filter === 'all' || u.role === filter) && found(search, u.name, u.id));
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search by name or ID')} label={t('Role')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['driver', roles.driver], ['dealer', roles.dealer], ['admin', roles.admin]]} />
      <DataTable key={filter + search} label={t('Accounts')} rows={shown} rowKey={(u) => u.id} empty={<EmptyState title={t('No matching accounts.')} />} columns={[
        { label: t('Name'), cell: (u) => u.name },
        { label: 'ID', cell: (u) => <span className="type-caption break-all text-text-2">{u.id}</span> },
        { label: t('Role'), cell: (u) => <>{roles[u.role]}{u.dealerRole && <span className="text-text-2"> · {t(roleLabel[u.dealerRole])}</span>}</> },
        { label: t('Status'), cell: (u) => <StatusBadge tone={u.active ? 'success' : 'neutral'}>{t(u.active ? 'Active' : 'Inactive')}</StatusBadge> },
        { label: t('Change'), end: true, cell: (u) => u.role === 'admin' ? '–' : (
          <span className="flex flex-wrap justify-end gap-2">
            {u.role === 'dealer' && <Button size="m" variant="ghost" onClick={() => setEditing({ user: u, action: 'role' })}>{t('Change role')}</Button>}
            <Button size="m" variant={u.active ? 'danger' : 'secondary'} onClick={() => setEditing({ user: u, action: 'status' })}>{t(u.active ? 'Deactivate' : 'Activate')}</Button>
          </span>
        ) },
      ]} />
      {editing && <EditUser user={editing.user} action={editing.action} close={() => setEditing(undefined)} onDone={(view) => {
        onDone(view);
        alert.success(t('Access updated for {name}.', { name: editing.user.name }));
        setEditing(undefined);
      }} />}
    </>
  );
}
