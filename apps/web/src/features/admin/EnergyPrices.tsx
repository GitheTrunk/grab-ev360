import { useState, type FormEvent } from 'react';
import type { AdminView } from '@ev360/contracts';
import { api, recordDate } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { useAction } from '@/hooks/useAction';

/** The two prices behind every fuel comparison. Staff also write where they come from. */
export function EnergyPrices({ energy, onDone }: { energy: AdminView['energy']; onDone: (view: AdminView) => void }) {
  const t = useT();
  const act = useAction();
  const [fuel, setFuel] = useState(String(energy.fuel_litre));
  const [kwh, setKwh] = useState(String(energy.kwh));
  const [source, setSource] = useState(energy.source);
  const [tried, setTried] = useState(false);
  const wrong = { fuel: !(Number(fuel) >= 0.1 && Number(fuel) <= 10), kwh: !(Number(kwh) >= 0.01 && Number(kwh) <= 5), source: !source.trim() };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.values(wrong).some(Boolean)) return;
    const next = await act.run(() => api.setEnergy({ fuel_litre: Number(fuel), kwh: Number(kwh), source: source.trim() }));
    if (next) { onDone(next); alert.success('Your changes are saved.'); }
  };
  const range = (min: number, max: number) => t('Write a number from {min} to {max}.', { min, max });
  return (
    <Card pad="wide">
      <div className="flex flex-col gap-1"><CardTitle className="type-h2">{t('Fuel and electricity prices')}</CardTitle><p className="type-body text-text-2">{t('Every saving a driver sees uses these two prices.')}</p></div>
      <form noValidate onSubmit={save} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Fuel, one litre ($)')} error={tried && wrong.fuel ? range(0.1, 10) : undefined}>{(control) => <Input {...control} type="number" inputMode="decimal" step={0.01} value={fuel} onChange={(e) => setFuel(e.target.value)} />}</Field>
          <Field label={t('Electricity, one kWh ($)')} error={tried && wrong.kwh ? range(0.01, 5) : undefined}>{(control) => <Input {...control} type="number" inputMode="decimal" step={0.01} value={kwh} onChange={(e) => setKwh(e.target.value)} />}</Field>
        </div>
        <Field label={t('Where the prices come from')} help={t('Last change: {time}', { time: energy.updated_at ? recordDate(energy.updated_at) : '–' })} error={tried && wrong.source ? t('Write the source and the date.') : undefined}>{(control) => <Input {...control} maxLength={200} value={source} onChange={(e) => setSource(e.target.value)} />}</Field>
        <p className="type-caption text-text-2">{t('What a driver paid for fuel comes from the daily records, so a new fuel price counts for the next records.')}</p>
        <div className="flex justify-end"><Button size="m" type="submit" busy={act.busy}>{t('Save the changes')}</Button></div>
      </form>
    </Card>
  );
}
