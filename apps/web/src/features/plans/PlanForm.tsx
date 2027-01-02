import { useState, type FormEvent } from 'react';
import type { VType } from '@ev360/contracts';
import { useT } from '@/app/providers/Language';
import { FilterChips } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { MAX_FEE_MONTH, TERMS, type PlanDraft } from './rules';

const TYPES: { value: VType; label: string }[] = [{ value: '2W', label: 'Motorbike' }, { value: '3W', label: 'Tuk-tuk' }, { value: '4W', label: 'Car' }];
/** field: [smallest, largest, step] */
const LIMIT = { fee_month: [0, MAX_FEE_MONTH, 0.1], min_down_pct: [0, 90, 1], min_earn_month: [0, 10000, 1], min_months_driving: [0, 120, 1], share_pct: [5, 30, 1], smallest: [1, 50, 0.5], nothing_under: [1, 100, 0.5] } as const;
type NumberKey = keyof typeof LIMIT;
const NUMBER_KEYS = Object.keys(LIMIT) as NumberKey[];

/** The dealer writes the whole plan here. Staff only approve it or send it back with a reason. */
export function PlanForm({ start, note, types: sells, busy, onSubmit, onCancel }: { start?: PlanDraft; note?: string; /** What this dealer sells. */ types?: VType[]; busy?: boolean; onSubmit: (plan: PlanDraft) => void; onCancel: () => void }) {
  const t = useT();
  const [name, setName] = useState(start?.name ?? '');
  const [types, setTypes] = useState<VType[]>(start?.types ?? (sells?.length === 1 ? sells : []));
  const [terms, setTerms] = useState<number[]>(start?.terms ?? []);
  const [n, setN] = useState<Record<NumberKey, string>>(() => Object.fromEntries(NUMBER_KEYS.map((key) => [key, !start ? '' : String(key === 'fee_month' ? start.fee_pct / 12 : start[key])])) as Record<NumberKey, string>);
  const [tried, setTried] = useState(false);

  const bad = (key: NumberKey) => { const [min, max] = LIMIT[key]; return n[key] === '' || !(Number(n[key]) >= min && Number(n[key]) <= max); };
  const ready = name.trim() && types.length && terms.length && !NUMBER_KEYS.some(bad);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!ready || busy) return;
    const { fee_month, ...rest } = n;
    const numbers = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, Number(value)])) as Omit<Record<NumberKey, number>, 'fee_month'>;
    onSubmit({ name: name.trim(), types, terms, fee_pct: Math.round(Number(fee_month) * 1200) / 100, ...numbers });
  };
  const number = (key: NumberKey, label: string, help?: string) => {
    const [min, max, step] = LIMIT[key];
    return (
      <Field label={label} help={help} error={tried && bad(key) ? t('Write a number from {min} to {max}.', { min, max }) : undefined}>
        {(control) => <Input {...control} type="number" inputMode="decimal" min={min} max={max} step={step} value={n[key]} onChange={(e) => setN({ ...n, [key]: e.target.value })} />}
      </Field>
    );
  };
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {note && <Notice tone="error"><b className="type-body-strong block">{t('EV360 staff sent this back')}</b>{note}</Notice>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card pad="wide">
          <CardTitle className="type-h2">{t('The plan')}</CardTitle>
          <Field label={t('Name')} error={tried && !name.trim() ? t('Write the name.') : undefined}>{(control) => <Input {...control} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Vehicle types')}</p><FilterChips label={t('Vehicle types')} options={TYPES.filter((x) => !sells || sells.includes(x.value)).map((x) => ({ ...x, label: t(x.label) }))} value={types} onChange={setTypes} />{tried && !types.length && <p role="alert" className="type-caption-medium text-error-text">{t('Choose one or more.')}</p>}</div>
          <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Months the driver can choose')}</p><FilterChips label={t('Months the driver can choose')} options={TERMS.map((value) => ({ value, label: value }))} value={terms} onChange={setTerms} />{tried && !terms.length && <p role="alert" className="type-caption-medium text-error-text">{t('Choose one or more.')}</p>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            {number('fee_month', t('Interest a month (%)'), t('{n}% or less', { n: MAX_FEE_MONTH }))}
            {number('min_down_pct', t('Money at the start (%)'), t('The old vehicle counts.'))}
          </div>
        </Card>
        <Card pad="wide">
          <CardTitle className="type-h2">{t('Who can have it')}</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {number('min_earn_month', t('Lowest earnings a month ($)'))}
            {number('min_months_driving', t('Months of driving'))}
          </div>
          {number('share_pct', t('Most the driver pays, from earnings (%)'), t('EV360 allows 30% or less.'))}
          <CardTitle>{t('Daily payment')}</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            {number('smallest', t('Smallest payment a day ($)'))}
            {number('nothing_under', t('Take nothing under ($)'))}
          </div>
        </Card>
      </div>
      <p className="text-text-2">{t('A driver sees only the months that pass all these rules.')}</p>
      {tried && !ready && <Notice tone="error">{t('Some details are missing or not right.')}</Notice>}
      <div className="flex flex-wrap justify-end gap-3"><Button size="m" variant="ghost" disabled={busy} onClick={onCancel}>{t('Cancel')}</Button><Button size="m" type="submit" busy={busy}>{t('Send to staff')}</Button></div>
    </form>
  );
}
