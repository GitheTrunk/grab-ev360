import { useState, type FormEvent, type ReactNode } from 'react';
import type { AdminView, PlanRecord, ProductInput, VType } from '@ev360/contracts';
import { api, day, money, recordDate } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert, ConfirmDialog } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckboxRow } from '@/components/ui/checkbox';
import { FilterChips } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { StatusBadge } from '@/components/ui/status-badge';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { EMPTY, inputOf, STATE, stateOf, TERMS } from './products';
import { ProductTest } from './ProductTest';

/** key: [smallest, largest, step]. The API checks the same limits. */
const LIMIT = {
  fee_pct: [0, 18, 0.1], min_down_pct: [0, 90, 1], min_balance: [0, 100000, 1], max_balance: [0, 100000, 1], min_earn_month: [0, 10000, 1], min_months_driving: [0, 120, 1], share_pct: [5, 30, 1],
  smallest: [0, 100, 0.5], nothing_under: [0, 1000, 0.5], grace_days: [0, 15, 1], early_fee_pct: [0, 5, 0.1],
} as const;
type NumberKey = keyof typeof LIMIT;
const KEYS = Object.keys(LIMIT) as NumberKey[];
const WHOLE: NumberKey[] = ['min_months_driving', 'grace_days'];

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return <Card pad="wide"><div className="flex flex-col gap-1"><CardTitle className="type-h2">{title}</CardTitle>{text && <p className="type-body text-text-2">{text}</p>}</div>{children}</Card>;
}

/** Staff write or change a repayment product. A change of the terms makes a new version, and old agreements keep theirs. */
export function ProductEditor({ product, dealers, onDone, onLeave }: { product?: PlanRecord; dealers: AdminView['dealers']; onDone: (view: AdminView) => void; onLeave: () => void }) {
  const t = useT();
  const act = useAction();
  const start = product ? inputOf(product) : EMPTY;
  const [text, setText] = useState({ name: start.name, code: start.code ?? '', starts_on: start.starts_on ?? '', ends_on: start.ends_on ?? '' });
  const [types, setTypes] = useState<VType[]>(start.types);
  const [terms, setTerms] = useState<number[]>(start.terms);
  const [only, setOnly] = useState<string[]>(start.dealers);
  const [flags, setFlags] = useState({ needs_approval: start.needs_approval, early_allowed: start.early_allowed });
  const [n, setN] = useState(() => Object.fromEntries(KEYS.map((key) => [key, String(start[key])])) as Record<NumberKey, string>);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState<'save' | 'on' | 'off' | 'archive' | null>(null);
  const versions = useLive((signal) => (product ? api.productVersions(product.id, signal) : Promise.resolve([])), 0, product ? `${product.id}@${product.version}` : '');

  const bad = (key: NumberKey) => { const [min, max] = LIMIT[key]; const x = Number(n[key]); return n[key] === '' || !(x >= min && x <= max) || (WHOLE.includes(key) && !Number.isInteger(x)); };
  const wrongCode = text.code !== '' && !/^[a-z0-9][a-z0-9-]{1,19}$/i.test(text.code.trim());
  const wrongRange = Number(n.min_balance) > Number(n.max_balance);
  const wrongDates = !!text.starts_on && !!text.ends_on && text.starts_on > text.ends_on;
  const ready = !!text.name.trim() && types.length > 0 && terms.length > 0 && !KEYS.some(bad) && !wrongCode && !wrongRange && !wrongDates;
  const archived = !!product?.archived_at;
  const locked = archived || (!!product && product.status !== 'approved');

  const draft = (): ProductInput => ({
    ...(Object.fromEntries(KEYS.map((key) => [key, Number(n[key])])) as Record<NumberKey, number>), ...flags, name: text.name.trim(), code: text.code.trim().toUpperCase() || null,
    starts_on: text.starts_on || null, ends_on: text.ends_on || null, types, terms, dealers: only, active: product?.active ?? false,
  });
  const send = async (call: () => Promise<AdminView>, message: string, leave = false) => {
    const next = await act.run(call);
    if (!next) return;
    setAsking(null);
    onDone(next);
    alert.success(message);
    if (leave) onLeave();
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!ready || act.busy || locked) return;
    if (product) setAsking('save'); else void send(() => api.saveProduct(draft()), t('{plan} is saved. It is still off.', { plan: text.name.trim() }), true);
  };

  const number = (key: NumberKey, label: string, help?: string, error?: string) => {
    const [min, max, step] = LIMIT[key];
    return <Field label={label} help={help} error={tried ? (bad(key) ? t('Write a number from {min} to {max}.', { min, max }) : error) : undefined}>{(control) => <Input {...control} type="number" inputMode="decimal" disabled={locked} min={min} max={max} step={step} value={n[key]} onChange={(e) => setN({ ...n, [key]: e.target.value })} />}</Field>;
  };
  const words = (key: keyof typeof text, label: string, props: { type?: string; maxLength?: number; help?: string; error?: string }) => (
    <Field label={label} help={props.help} error={tried ? props.error : undefined}>{(control) => <Input {...control} type={props.type} maxLength={props.maxLength} disabled={locked} value={text[key]} onChange={(e) => setText({ ...text, [key]: e.target.value })} />}</Field>
  );
  const state = product && stateOf(product);
  const two = 'grid gap-4 sm:grid-cols-2';
  const must = tried && <p role="alert" className="type-caption-medium text-error-text">{t('Choose one or more.')}</p>;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-6">
      <form noValidate onSubmit={save} className="flex min-w-0 flex-col gap-4">
        {product && state && (
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge tone={STATE[state][1]}>{t(STATE[state][0])}</StatusBadge>
            <span className="type-body min-w-0 flex-1 text-text-2">{t('version {n}', { n: product.version })}</span>
            {!locked && <Button size="m" variant="secondary" onClick={() => setAsking(product.active ? 'off' : 'on')}>{t(product.active ? 'Switch off' : 'Switch on')}</Button>}
            {product.status === 'approved' && (archived
              ? <Button size="m" variant="secondary" busy={act.busy} onClick={() => void send(() => api.archiveProduct(product.id, false), t('{plan} is back. It is still off.', { plan: product.name }))}>{t('Take out of the archive')}</Button>
              : <Button size="m" variant="ghost" onClick={() => setAsking('archive')}>{t('Archive')}</Button>)}
          </div>
        )}
        {archived && <Notice>{t('This product is in the archive. Take it out to change it.')}</Notice>}
        {product && product.status !== 'approved' && <Notice tone="warning">{t('A dealer made this plan. Answer it under Approvals first.')}</Notice>}
        <Section title={t('The product')} text={t('All numbers are examples until a finance partner agrees.')}>
          <div className={two}>{words('name', t('Name'), { maxLength: 60, error: text.name.trim() ? undefined : t('Write the name.') })}{words('code', t('Code'), { maxLength: 20, help: t('Letters, numbers and dashes, such as TUKTUK-12.'), error: wrongCode ? t('Use 2 to 20 letters, numbers and dashes for the code') : undefined })}</div>
          <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Vehicle types')}</p><FilterChips label={t('Vehicle types')} options={(['2W', '3W', '4W'] as const).map((value) => ({ value, label: t(TYPE_NAME[value]) }))} value={types} onChange={locked ? () => {} : setTypes} />{!types.length && must}</div>
          <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Months the driver can choose')}</p><FilterChips label={t('Months the driver can choose')} options={[...new Set([...TERMS, ...terms])].sort((a, b) => a - b).map((value) => ({ value, label: value }))} value={terms} onChange={locked ? () => {} : setTerms} />{!terms.length && must}</div>
          <div className={two}>{number('fee_pct', t('Interest a year (%)'), t('{n}% a month, on what is still owed', { n: Math.round((Number(n.fee_pct) / 12) * 1000) / 1000 }))}{number('min_down_pct', t('Money at the start (%)'), t('The old vehicle counts.'))}</div>
          <div className={two}>{number('min_balance', t('Smallest loan ($)'))}{number('max_balance', t('Largest loan ($)'), undefined, wrongRange ? t('The smallest loan is above the largest loan') : undefined)}</div>
        </Section>
        <Section title={t('Who can have it')}>
          <div className={two}>{number('min_earn_month', t('Lowest earnings a month ($)'))}{number('min_months_driving', t('Months of driving'))}</div>
          {number('share_pct', t('Most the driver pays, from earnings (%)'), t('EV360 allows 30% or less.'))}
          <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Only these dealers')}</p><FilterChips label={t('Only these dealers')} options={dealers.filter((d) => d.kind !== 'repair').map((d) => ({ value: d.id, label: d.name }))} value={only} onChange={locked ? () => {} : setOnly} /><p className="type-caption text-text-2">{t('Choose none for every dealer.')}</p></div>
          <CheckboxRow disabled={locked} checked={flags.needs_approval} onChange={(x) => setFlags({ ...flags, needs_approval: x })}>{t('A finance partner has to approve each driver')}</CheckboxRow>
        </Section>
        <Section title={t('Paying')}>
          <div className={two}>{number('grace_days', t('Extra days before a payment is late'))}{number('early_fee_pct', t('Fee for paying everything early (%)'), t('Of what is still owed.'))}</div>
          <CheckboxRow disabled={locked} checked={flags.early_allowed} onChange={(x) => setFlags({ ...flags, early_allowed: x })}>{t('The driver may pay early')}</CheckboxRow>
          <CardTitle>{t('Daily payment')}</CardTitle>
          <div className={two}>{number('smallest', t('Smallest payment a day ($)'))}{number('nothing_under', t('Take nothing under ($)'), t('The driver keeps everything on a slow day'))}</div>
        </Section>
        <Section title={t('When')} text={t('Leave empty for no first or last day.')}>
          <div className={two}>{words('starts_on', t('First day'), { type: 'date' })}{words('ends_on', t('Last day'), { type: 'date', error: wrongDates ? t('The last day is before the first day') : undefined })}</div>
        </Section>
        {tried && !ready && <Notice tone="error">{t('Some details are missing or not right.')}</Notice>}
        <div className="flex flex-wrap justify-end gap-3"><Button size="m" variant="ghost" disabled={act.busy} onClick={onLeave}>{t('Back to the list')}</Button>{!locked && <Button size="m" type="submit" busy={act.busy && !asking}>{t(product ? 'Save the changes' : 'Save the product')}</Button>}</div>
      </form>
      <div className="flex min-w-0 flex-col gap-4">
        <ProductTest product={ready ? draft() : null} />
        {product && (
          <Card pad="wide">
            <CardTitle>{t('Versions')}</CardTitle>
            <ol className="flex flex-col divide-y divide-border">
              {(versions.data ?? []).map(({ version, created_at, terms: x }) => (
                <li key={version} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <span className="type-body-strong">{t('version {n}', { n: version })}</span>
                  <span className="type-caption text-text-2">{recordDate(created_at)}</span>
                  <span className="type-body">{t('{fee}% a year, {months} months, {from} to {to}', { fee: x.fee_pct, months: x.terms.join(', '), from: money(x.min_balance), to: money(x.max_balance) })}</span>
                  <span className="type-caption text-text-2">{t('{share}% of earnings, {days} extra days, {early}% early fee', { share: x.share_pct, days: x.grace_days, early: x.early_fee_pct })}{x.starts_on && ` · ${day(x.starts_on)}`}{x.ends_on && ` – ${day(x.ends_on)}`}</span>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
      {product && (
        <>
          <ConfirmDialog open={asking === 'save'} onOpenChange={() => setAsking(null)} busy={act.busy} title={t('Save these changes?')} text={t('New drivers get the new terms. Drivers who already sent a request or signed keep theirs.')} confirm={t('Save')} onConfirm={() => void send(() => api.saveProduct(draft(), product.id), t('Your changes are saved.'))} />
          <ConfirmDialog open={asking === 'on'} onOpenChange={() => setAsking(null)} busy={act.busy} title={t('Switch on {plan}?', { plan: product.name })} text={t('Drivers can choose it at once.')} confirm={t('Switch on')} onConfirm={() => void send(() => api.saveProduct({ active: true }, product.id), t('{plan} is on', { plan: product.name }))} />
          <ConfirmDialog open={asking === 'off'} onOpenChange={() => setAsking(null)} danger busy={act.busy} title={t('Switch off {plan}?', { plan: product.name })} text={t('No new driver can choose it. Running loans do not change.')} confirm={t('Switch off')} onConfirm={() => void send(() => api.saveProduct({ active: false }, product.id), t('{plan} is off', { plan: product.name }))} />
          <ConfirmDialog open={asking === 'archive'} onOpenChange={() => setAsking(null)} danger busy={act.busy} title={t('Archive {plan}?', { plan: product.name })} text={t('It goes off and leaves the list. Running loans do not change, and you can take it back.')} confirm={t('Archive')} onConfirm={() => void send(() => api.archiveProduct(product.id, true), t('{plan} is in the archive', { plan: product.name }), true)} />
        </>
      )}
    </div>
  );
}
