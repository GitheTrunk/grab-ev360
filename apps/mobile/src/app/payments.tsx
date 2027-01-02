import { useState } from 'react';
import { Redirect } from 'expo-router';
import { money } from '@ev360/shared';
import { Button, Card, Choice, Detail, Field, Label, Page, Row } from '@/components/ui';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';
import { normalizeNumber } from '@/features/journey';

export default function Payments() {
  const { t, date } = useLocale();
  const { view, api, update, busy, demo } = useDriver();
  const [method, setMethod] = useState<'pin' | 'khqr'>('pin');
  const [pin, setPin] = useState('');
  const plan = view.my_ev;
  if (!plan) return <Redirect href="/applications" />;
  const next = plan.next;
  const validPin = /^\d{6}$/.test(pin);
  return (
    <Page title={t('My EV')} back>
      <Card highlight>
        <Label tone="heading">{view.ev?.model}</Label>
        <Detail label={t('Paid')} value={money(plan.paid, true)} />
        <Detail label={t('Paid instalments')} value={t('{paid} of {total}', { paid: plan.paid_count, total: plan.count })} />
        <Detail label={t('Remaining balance')} value={money(plan.left, true)} />
      </Card>
      {next && demo && <Card>
        <Label tone="heading">{t('Simulated payment')}</Label>
        <Detail label={date(next.due)} value={money(next.amount, true)} />
        <Row>
          <Choice selected={method === 'pin'} onPress={() => setMethod('pin')}>{t('PIN')}</Choice>
          <Choice selected={method === 'khqr'} onPress={() => setMethod('khqr')}>{t('KHQR')}</Choice>
        </Row>
        {method === 'pin' && <Field label={t('Demo PIN')} secureTextEntry keyboardType="number-pad"
          maxLength={6} value={pin} onChangeText={input => setPin(normalizeNumber(input))} />}
        {method === 'pin' && !!pin && !validPin && <Label tone="error">{t('Enter a six-digit PIN.')}</Label>}
        <Button disabled={method === 'pin' && !validPin} busy={busy} onPress={() => {
          void update(() => api.simulatePayment(next.n, method, method === 'pin' ? pin : undefined));
          setPin('');
        }}>{t('Simulate payment')}</Button>
      </Card>}
      <Card>
        <Label tone="heading">{t('Payment schedule')}</Label>
        {plan.rows.map(payment => (
          <Detail key={payment.n} label={date(payment.due) + ' · ' + (payment.paid_at ? t('Paid') : payment.late ? t('Overdue') : t('Due'))}
            value={money(payment.amount, true)} />
        ))}
      </Card>
    </Page>
  );
}
