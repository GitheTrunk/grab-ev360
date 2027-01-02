import { useState } from 'react';
import { router } from 'expo-router';
import { money } from '@ev360/shared';
import { Button, Card, Choice, Detail, Field, Label, Page, Row } from '@/components/ui';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';
import { normalizeNumber, validAmount } from './journey';

export function DetailsForm({ onboarding = false }: { onboarding?: boolean }) {
  const { t } = useLocale();
  const { view, api, update, logout, busy } = useDriver();
  const { driver } = view;
  const [tradeIn, setTradeIn] = useState(driver.trade_in);
  const [balance, setBalance] = useState(String(driver.vehicle_loan));
  const [debts, setDebts] = useState(String(driver.other_debt_day));
  const valid = validAmount(debts, 1000) && (!tradeIn || validAmount(balance, 100000));

  async function submit() {
    const saved = await update(() => api.setDetails({
      tradeIn, vehicleLoan: tradeIn ? Number(balance) : undefined, perDay: Number(debts),
    }), true);
    if (saved && !onboarding) router.replace('/marketplace');
  }
  return (
    <Page back={!onboarding} title={t('Your numbers')}>
      <Card>
        <Label tone="heading">{driver.name}</Label>
        <Detail label={t('Your vehicle')} value={driver.old_vehicle + ' · ' + driver.old_year} />
        <Detail label={t('Average daily earnings')} value={money(driver.earn_day, true)} />
        <Detail label={t('Existing loan repayments')} value={money(driver.debt_day, true) + t('/day')} />
      </Card>
      <Card>
        <Label tone="heading">{t('Trade in your vehicle')}</Label>
        <Row>
          <Choice selected={tradeIn} onPress={() => setTradeIn(true)}>{t('Yes')}</Choice>
          <Choice selected={!tradeIn} onPress={() => setTradeIn(false)}>{t('No, I keep it')}</Choice>
        </Row>
        {tradeIn && <Field label={t('Loan balance on this vehicle ($)')} keyboardType="decimal-pad"
          selectTextOnFocus value={balance} onChangeText={value => setBalance(normalizeNumber(value))} />}
        <Field label={t('Other loan payments per day ($)')} keyboardType="decimal-pad"
          selectTextOnFocus value={debts} onChangeText={value => setDebts(normalizeNumber(value))} />
        {!valid && <Label tone="error">{t('Enter valid amounts. Maximum vehicle loan $100,000 and other payments $1,000 per day.')}</Label>}
        <Button disabled={!valid} busy={busy} onPress={submit}>{t('Save and continue')}</Button>
      </Card>
      {onboarding && <Button secondary disabled={busy} onPress={logout}>{t('Sign out')}</Button>}
    </Page>
  );
}
