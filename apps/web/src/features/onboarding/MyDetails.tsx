import { useState, type FormEvent } from 'react';
import { WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { api, type DetailsInput } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipGroup, ChipOption } from '@/components/ui/chip';
import { Field, Input } from '@/components/ui/field';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

const cents = (n: number) => Math.round(n * 100) / 100;

function YesNo({ question, value, onChange, no }: { question: string; value: boolean; onChange: (yes: boolean) => void; no?: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <p className="type-body-strong">{question}</p>
      <ChipGroup aria-label={question} value={value ? 'yes' : 'no'} onValueChange={(next) => onChange(next === 'yes')}>
        <ChipOption value="yes">{t('Yes')}</ChipOption><ChipOption value="no">{no ?? t('No')}</ChipOption>
      </ChipGroup>
    </div>
  );
}

/** What only the driver knows. Most drivers never open this page: without an answer there is a trade-in and no loan. */
export function MyDetails({ v, act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const { driver } = v;
  const [tradeIn, setTradeIn] = useState(driver.trade_in);
  const [owes, setOwes] = useState(driver.vehicle_loan > 0);
  const [owed, setOwed] = useState(driver.vehicle_loan ? String(driver.vehicle_loan) : '');
  const [repays, setRepays] = useState(driver.other_debt_day > 0);
  const [monthly, setMonthly] = useState(driver.other_debt_day ? cents(driver.other_debt_day * WORK_DAYS_PER_MONTH).toFixed(2) : '');
  const [tried, setTried] = useState(false);
  const bad = (text: string, max: number) => !(Number(text) > 0 && Number(text) <= max);
  const wrongOwed = tradeIn && owes && bad(owed, 100_000);
  const wrongMonthly = repays && bad(monthly, 1000 * WORK_DAYS_PER_MONTH);

  async function save(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (wrongOwed || wrongMonthly || busy) return;
    const data: DetailsInput = {};
    const vehicleLoan = owes ? cents(Number(owed)) : 0;
    const perDay = repays ? cents(Number(monthly) / WORK_DAYS_PER_MONTH) : 0;
    if (tradeIn !== driver.trade_in) data.tradeIn = tradeIn;
    if (tradeIn && vehicleLoan !== driver.vehicle_loan) data.vehicleLoan = vehicleLoan;
    if (perDay !== driver.other_debt_day) data.perDay = perDay;
    if (!Object.keys(data).length || (await act(() => api.setDetails(data), undefined, 'Your details are saved'))) back();
  }
  const amount = (label: string, help: string, value: string, set: (text: string) => void, wrong: boolean) => (
    <Field label={label} help={help} error={tried && wrong ? t('Write the amount, more than $0.') : undefined}>
      {(control) => <Input {...control} type="number" inputMode="decimal" min={0} step="0.01" value={value} onChange={(e) => set(e.target.value)} />}
    </Field>
  );
  return (
    <DriverPage title={t('My loans and vehicle')} back={back} error={error} actions={<Button type="submit" form="my-details" busy={busy}>{t('Save')}</Button>}>
      <form id="my-details" noValidate onSubmit={save} className="flex flex-col gap-4">
        <Card>
          <YesNo question={t('Do you want to trade in this vehicle?')} value={tradeIn} onChange={setTradeIn} no={t('No, I keep it')} />
          {tradeIn && <YesNo question={t('Do you still owe money on this vehicle?')} value={owes} onChange={setOwes} />}
          {tradeIn && owes && amount(t('How much is left to pay in total? ($)'), t('Your trade-in value pays this off first. Dealers see this amount.'), owed, setOwed, wrongOwed)}
        </Card>
        <Card>
          <YesNo question={t('Do you repay any other loan?')} value={repays} onChange={setRepays} />
          {repays && amount(t('How much each month? ($)'), t('Your driver app cannot see these. They keep your plan within what you can pay.'), monthly, setMonthly, wrongMonthly)}
        </Card>
      </form>
    </DriverPage>
  );
}
