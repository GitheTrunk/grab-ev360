import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Card, Detail, Label, Page, Photo } from '@/components/ui';
import { nextAction, nextStep, requestStatus } from '@/features/journey';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Applications() {
  const { t, date } = useLocale();
  const { view, api, update, busy, refresh } = useDriver();
  const { driver, ev } = view;
  const [confirm, setConfirm] = useState(false);
  return (
    <Page title={t('Request')}>
      <Card>
        {ev && <><Photo type={ev.type} /><Label tone="title">{ev.model}</Label></>}
        <Detail label={t('Request status')} value={t(requestStatus(view))} />
        {view.accepted && <Label>{view.accepted.dealer}</Label>}
        {driver.handover_at && <Detail label={t('Handover time')} value={date(driver.handover_at, true)} />}
        <Button onPress={() => router.push(nextStep(driver.stage))}>{t(nextAction[driver.stage])}</Button>
        {driver.stage === 'requested' && <>
          {confirm && <>
            <Label tone="heading">{t('Cancel this request?')}</Label>
            <Label>{t('This removes your current offers. You can submit a new request.')}</Label>
          </>}
          <Button secondary disabled={busy} onPress={async () => {
            if (confirm) await update(api.cancelRequest);
            setConfirm(!confirm);
          }}>{confirm ? t('Confirm cancellation') : t('Cancel request')}</Button>
          {confirm && <Button secondary disabled={busy} onPress={() => setConfirm(false)}>{t('Keep request')}</Button>}
        </>}
      </Card>
      <Button secondary onPress={refresh}>{t('Refresh')}</Button>
    </Page>
  );
}
