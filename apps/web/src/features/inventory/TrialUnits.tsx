import { useState } from 'react';
import { api, type InventoryView } from '@/api';
import { useT } from '@/app/providers/Language';
import { Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { useAction } from '@/hooks/useAction';

/** The vehicles a dealer lends for free trials. Each one has a serial number, so nobody gets the same one twice. */
export function TrialUnits({ data, canManage, onDone }: { data: InventoryView; canManage: boolean; onDone: (next: InventoryView) => void }) {
  const t = useT();
  const act = useAction();
  const [evId, setEv] = useState('');
  const [serial, setSerial] = useState('');
  return (
    <Card pad="wide">
      <CardTitle>{t('Vehicles for free trials')}</CardTitle>
      {data.units.length ? <ul className="divide-y divide-border">{data.units.map((unit) => <li key={unit.id} className="flex justify-between gap-3 py-2"><span>{unit.model}</span><span className="text-text-2">{unit.serial}</span></li>)}</ul> : <p className="text-text-2">{t('No trial vehicle yet. Drivers cannot book a free trial.')}</p>}
      {canManage && data.models.length > 0 && (
        <form className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={async (event) => { event.preventDefault(); const next = await act.run(() => api.addUnit(evId, serial.trim())); if (next) { onDone(next); setSerial(''); alert.success('The vehicle is added'); } }}>
          <Field label={t('EV model')}>{(control) => <Select value={evId} onValueChange={setEv}><SelectTrigger {...control}><SelectValue placeholder={t('Choose a model')} /></SelectTrigger><SelectContent>{data.models.map((ev) => <SelectItem key={ev.id} value={ev.id}>{ev.model}</SelectItem>)}</SelectContent></Select>}</Field>
          <Field label={t('Serial number')}>{(control) => <Input {...control} maxLength={50} value={serial} onChange={(e) => setSerial(e.target.value)} />}</Field>
          <Button size="m" type="submit" variant="secondary" busy={act.busy} disabled={!evId || !serial.trim()}>{t('Add')}</Button>
        </form>
      )}
    </Card>
  );
}
