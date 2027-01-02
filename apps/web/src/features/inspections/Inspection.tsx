import { useState } from 'react';
import { api, money, type InventoryView, type Valuation } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/field';
import { useAction } from '@/hooks/useAction';
import { useDemoMode } from '@/app/providers/AuthMode';
import { Evidence } from './Evidence';

type Props = { requestId: string; canRespond: boolean; valuation?: Valuation; onDone: (next: InventoryView) => void };

export function Inspection({ requestId, canRespond, valuation, onDone }: Props) {
  const t = useT();
  const act = useAction();
  const demo = useDemoMode();
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  if (valuation) {
    return (
      <Card>
        <p className="type-body-strong">{t('Inspected value {amount}', { amount: money(valuation.value, true) })}</p>
        <p>{valuation.notes}</p>
        {!demo && <Evidence requestId={requestId} canUpload={canRespond} />}
      </Card>
    );
  }
  if (!canRespond) return null;
  return (
    <Card><details>
      <summary className="cursor-pointer py-3 type-body-strong text-primary-text">{t('Inspect trade-in')}</summary>
      <form className="flex flex-col gap-4" onSubmit={async (event) => {
        event.preventDefault();
        const next = await act.run(() => api.inspect(requestId, Number(value), notes.trim()));
        if (next) { onDone(next); alert.success('The inspection is saved'); }
      }}>
        <Field label={t('Inspection notes')}>{(control) => <Textarea {...control} value={notes} maxLength={200} required onChange={(e) => setNotes(e.target.value)} />}</Field>
        <Field label={t('Trade-in value ($)')}>{(control) => <Input {...control} type="number" min={0} max={100000} step="0.01" required value={value} onChange={(e) => setValue(e.target.value)} />}</Field>
        <Button size="m" type="submit" busy={act.busy} disabled={!notes.trim()}>{t('Save inspection')}</Button>
      </form>
    </details></Card>
  );
}
