import { useState } from 'react';
import { api, type CreatedDealer, type DealerRole } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { useAction } from '@/hooks/useAction';
import { DealerRoleField } from './DealerRole';
import { emailOk } from './DealerForm';

/** Gives one more person at a dealer access. The person already has a confirmed sign-in email. */
export function AddAccount({ dealer, close, onDone }: { dealer: { id: string; name: string }; close: () => void; onDone: (created: CreatedDealer) => void }) {
  const t = useT();
  const act = useAction();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<DealerRole>('viewer');
  return (
    <Dialog open onOpenChange={() => { if (!act.busy) close(); }}>
      <DialogContent closable={false}>
        <form className="flex flex-col gap-4" onSubmit={async (event) => {
          event.preventDefault();
          const made = await act.run(() => api.createDealer({ dealerId: dealer.id, dealerRole: role, email: email.trim() }));
          if (made) onDone(made);
        }}>
          <DialogTitle className="pr-0">{t('Add dealer account')}</DialogTitle>
          <DialogDescription>{dealer.name}</DialogDescription>
          <Field label={t('Email address')} help={t('This person must already have a confirmed sign-in email.')}>
            {(control) => <Input {...control} type="email" required maxLength={254} autoCapitalize="none" autoComplete="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />}
          </Field>
          <DealerRoleField value={role} onChange={setRole} />
          <Button block type="submit" busy={act.busy} disabled={!emailOk(email)}>{t('Add dealer account')}</Button>
          <Button block variant="ghost" disabled={act.busy} onClick={close}>{t('Cancel')}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
