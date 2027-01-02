import { useState } from 'react';
import type { ProductInput, ProductTest as Result, VType } from '@ev360/contracts';
import { api, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { ChipGroup, ChipOption } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/field';
import { StatusBadge } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { useAction } from '@/hooks/useAction';

const FIELDS = [['price', 'EV price ($)'], ['tradein_value', 'Value of the old vehicle ($)'], ['earn_day', 'Earnings a day ($)'], ['loans_day', 'Other loans a day ($)'], ['months_driving', 'Months of driving']] as const;
const CHECKS = { type: 'For this vehicle type', amount: 'The loan is inside the amounts', earnings: 'Earns enough', months_driving: 'Drives long enough', dates: 'Inside the dates' } as const;

/** Tries the product as it is on the page, also before it is saved. The API does the math with the same rules drivers get. */
export function ProductTest({ product }: { product: ProductInput | null }) {
  const t = useT();
  const act = useAction();
  const [type, setType] = useState<VType>('3W');
  const [n, setN] = useState({ price: '2200', tradein_value: '1200', earn_day: '22', loans_day: '0', months_driving: '30' });
  const [result, setResult] = useState<Result | null>(null);
  const change = (key: keyof typeof n, value: string) => { setN({ ...n, [key]: value }); setResult(null); };
  const ready = product && Object.values(n).every((x) => x !== '' && Number(x) >= 0);
  return (
    <Card pad="wide">
      <div className="flex flex-col gap-1"><CardTitle>{t('Try it with an example driver')}</CardTitle><p className="type-body text-text-2">{t('Uses what is on the page now. Nothing is saved.')}</p></div>
      <ChipGroup aria-label={t('Vehicle type')} value={type} onValueChange={(x) => { setType(x as VType); setResult(null); }}>{(['2W', '3W', '4W'] as const).map((x) => <ChipOption key={x} value={x}>{t(TYPE_NAME[x])}</ChipOption>)}</ChipGroup>
      <div className="grid items-end gap-3 sm:grid-cols-2">{FIELDS.map(([key, label]) => <Field key={key} label={t(label)}>{(control) => <Input {...control} type="number" inputMode="decimal" min={0} value={n[key]} onChange={(e) => change(key, e.target.value)} />}</Field>)}</div>
      <Button block size="m" variant="secondary" disabled={!ready} busy={act.busy} onClick={async () => {
        const next = await act.run(() => api.testProduct(product!, { type, price: Number(n.price), tradein_value: Number(n.tradein_value), earn_day: Number(n.earn_day), loans_day: Number(n.loans_day), months_driving: Math.round(Number(n.months_driving)) }));
        if (next) setResult(next);
      }}>{t('Try it')}</Button>
      {!product && <p className="type-caption text-text-2">{t('Fill in the product first.')}</p>}
      {result && (
        <div data-slot="test-result" className="flex flex-col gap-4">
          <SummaryList>
            <SummaryRow total label={t('The driver borrows')} value={money(result.balance, true)} />
            {result.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={money(result.cash_down, true)} />}
            <SummaryRow label={t('Most the driver can pay a month')} value={money(result.limit_month, true)} />
          </SummaryList>
          <CheckList items={(Object.keys(CHECKS) as (keyof typeof CHECKS)[]).map((key) => ({ ok: result.checks[key], text: t(CHECKS[key]) }))} />
          <Table>
            <TableHeader><TableRow><TableHead>{t('Months')}</TableHead><TableHead className="text-right">{t('A month')}</TableHead><TableHead className="text-right">{t('Driver sees it')}</TableHead></TableRow></TableHeader>
            <TableBody>{result.terms.map((x) => <TableRow key={x.months}><TableCell>{x.months}</TableCell><TableCell className="text-right tabular-nums">{money(x.monthly, true)}</TableCell><TableCell className="text-right"><StatusBadge tone={x.fits ? 'success' : 'neutral'}>{t(x.fits ? 'Yes' : 'No')}</StatusBadge></TableCell></TableRow>)}</TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
