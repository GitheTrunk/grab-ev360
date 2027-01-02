import { useState } from 'react';
import { api, type DealerRequest, type DealerView, type DeclineReason } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { useAction } from '@/hooks/useAction';
import { DECLINED } from '@/features/offers/declines';

export function DeclineForm({ r, onDone, onClose }: { r: DealerRequest; onDone: (v: DealerView) => void; onClose: () => void }) {
  const t = useT();
  const act = useAction();
  const [reason, setReason] = useState<DeclineReason | ''>('');
  const [note, setNote] = useState('');
  const reasons = (Object.keys(DECLINED) as DeclineReason[]).filter((x) => r.trade_in || (x !== 'condition' && x !== 'papers'));
  return (
    <Card><form
      className="flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!reason) return;
        const next = await act.run(() => api.declineRequest(r.id, { reason, note }));
        if (next) onDone(next);
      }}
    >
      <Field label={t('Why not?')}>
        {(control) => (
          <Select value={reason} onValueChange={(next) => setReason(next as DeclineReason)}>
            <SelectTrigger {...control}><SelectValue placeholder={t('Choose a reason')} /></SelectTrigger>
            <SelectContent>{reasons.map((x) => <SelectItem key={x} value={x}>{t(DECLINED[x])}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </Field>
      <Field label={t(reason === 'other' ? 'Write the reason' : 'What can the driver change? (optional)')}>
        {(control) => <Input {...control} maxLength={200} required={reason === 'other'} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <p className="type-body text-text-2">{t('The driver sees this. You cannot send an offer for this request afterwards.')}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="m" type="submit" variant="destructive" busy={act.busy} disabled={!reason}>{t('Decline request')}</Button>
        <Button size="m" variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </form></Card>
  );
}
