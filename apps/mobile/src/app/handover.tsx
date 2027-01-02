import { Redirect } from 'expo-router';
import { Button, Card, Label, Page } from '@/components/ui';
import { Appointment } from '@/features/Appointment';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Handover() {
  const { t, date } = useLocale();
  const { view, api, update, busy, refresh } = useDriver();
  const { driver, accepted } = view;
  if (driver.stage === 'completed') return <Redirect href="/payments" />;
  if (!accepted) return <Redirect href="/applications" />;
  return (
    <Page title={t('Handover')} back>
      <Card highlight>
        <Label tone="heading">{accepted.ev_model} · {accepted.dealer}</Label>
        {driver.handover_at && <>
          <Label>{date(driver.handover_at, true)}</Label>
          <Label>{driver.handover_ok ? t('Handover confirmed') : t('Waiting for the dealer to confirm.')}</Label>
        </>}
      </Card>
      {!driver.handover_ok && <Appointment busy={busy} submit={at => update(() => api.proposeHandover(at.toISOString()))}
        label={driver.handover_at ? t('Change time') : t('Propose time')} />}
      <Button secondary onPress={refresh}>{t('Refresh')}</Button>
    </Page>
  );
}
