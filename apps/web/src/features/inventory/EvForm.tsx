import { useId, useState, type FormEvent } from 'react';
import type { EvInput, VType } from '@ev360/contracts';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { ChipGroup, ChipOption } from '@/components/ui/chip';
import { Field, Input, Label } from '@/components/ui/field';
import { Toggle } from '@/components/ui/toggle';
import { TYPE_NAME } from '@/components/vehicleTypes';

export type EvDraft = EvInput;
const LIMIT = { price: [500, 100000], range_km: [10, 1000], kwh_100km: [1, 60], stock: [0, 999] } as const;
type Key = keyof typeof LIMIT;
const KEYS = Object.keys(LIMIT) as Key[];

/** One EV the dealer sells. Drivers see it when it is shown and in stock. */
export function EvForm({ start, types, busy, onSubmit, onCancel }: { start?: EvDraft; /** What this dealer sells. */ types: VType[]; busy?: boolean; onSubmit: (ev: EvDraft) => void; onCancel: () => void }) {
  const t = useT();
  const shownId = useId();
  const [model, setModel] = useState(start?.model ?? '');
  const [type, setType] = useState<VType>(start?.type ?? types[0]);
  const [shown, setShown] = useState(start?.shown ?? true);
  const [n, setN] = useState<Record<Key, string>>({ price: start ? String(start.price) : '', range_km: start ? String(start.range_km) : '', kwh_100km: start ? String(start.kwh_100km) : '', stock: start ? String(start.stock) : '1' });
  const [tried, setTried] = useState(false);
  const bad = (key: Key) => n[key] === '' || !(Number(n[key]) >= LIMIT[key][0] && Number(n[key]) <= LIMIT[key][1]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!model.trim() || KEYS.some(bad) || busy) return;
    onSubmit({ model: model.trim(), type, shown, price: Number(n.price), range_km: Number(n.range_km), kwh_100km: Number(n.kwh_100km), stock: Number(n.stock) });
  };
  const number = (key: Key, label: string) => (
    <Field label={label} error={tried && bad(key) ? t('Write a number from {min} to {max}.', { min: LIMIT[key][0], max: LIMIT[key][1] }) : undefined}>
      {(control) => <Input {...control} type="number" inputMode="numeric" min={LIMIT[key][0]} max={LIMIT[key][1]} value={n[key]} onChange={(e) => setN({ ...n, [key]: e.target.value })} />}
    </Field>
  );
  return (
    <form noValidate onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Vehicle details')}</CardTitle>
        <div className="flex flex-col gap-2">
          <p className="type-body-medium">{t('Vehicle type')}</p>
          <ChipGroup aria-label={t('Vehicle type')} value={type} disabled={!!start} onValueChange={(next) => setType(next as VType)}>{types.map((x) => <ChipOption key={x} value={x}>{t(TYPE_NAME[x])}</ChipOption>)}</ChipGroup>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Name')} error={tried && !model.trim() ? t('Write the name.') : undefined}>{(control) => <Input {...control} maxLength={60} value={model} onChange={(e) => setModel(e.target.value)} />}</Field>
          {number('price', t('Price ($)'))}
          {number('range_km', t('Range on one battery (km)'))}
          {number('kwh_100km', t('Energy for 100 km (kWh)'))}
          {number('stock', t('In stock'))}
        </div>
      </Card>
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Listing')}</CardTitle>
        <div className="flex min-h-11 items-center justify-between gap-4"><span><Label htmlFor={shownId}>{t('Show to drivers')}</Label><span className="type-caption block text-text-2">{t('Turn it off to take the EV out of the list.')}</span></span><Toggle id={shownId} checked={shown} onCheckedChange={setShown} /></div>
        <div className="flex flex-col gap-2"><Button block size="m" type="submit" busy={busy}>{t('Save')}</Button><Button block size="m" variant="ghost" disabled={busy} onClick={onCancel}>{t('Cancel')}</Button></div>
      </Card>
    </form>
  );
}
