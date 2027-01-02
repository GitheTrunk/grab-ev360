import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Button, Card, Detail, Field, Label, Page } from '@/components/ui';
import { useTrials } from '@/features/useTrials';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Referrals() {
  const { t } = useLocale();
  const { api, view: driverView } = useDriver();
  const { view, error, refresh, saving, save } = useTrials();
  const [code, setCode] = useState('');
  const normalized = code.toUpperCase().trim();

  return (
    <Page title={t('Driver referrals')} back refresh={refresh}>
      {!view && !error && <ActivityIndicator />}
      {view && <>
        <Card highlight>
          <Label>{t('Your referral code')}</Label>
          <Label tone="title">{view.referralCode}</Label>
          <Detail label={t('Referral rewards')} value={view.rewards} />
          <Label tone="caption">{t('You earn one reward when the other driver completes the handover.')}</Label>
        </Card>
        {view.referred ? <Label>{t('Referral code applied.')}</Label>
          : driverView.driver.stage !== 'completed' && <Card>
            <Field label={t('Code from another driver')} value={code}
              autoCapitalize="characters" maxLength={16} onChangeText={setCode} />
            {!!code && (!/^[A-F0-9]{16}$/.test(normalized) || normalized === view.referralCode) &&
              <Label tone="error">{t('Use the 16-character code from another driver.')}</Label>}
            <Button disabled={!/^[A-F0-9]{16}$/.test(normalized) || normalized === view.referralCode} busy={saving}
              onPress={() => save(() => api.refer(normalized), 'Could not apply this code. Check the code and try again.')}>
              {t('Apply code')}
            </Button>
          </Card>}
      </>}
      {error && <Card>
        <Label tone="error">{t(error)}</Label>
        <Button secondary onPress={refresh}>{t('Refresh')}</Button>
      </Card>}
    </Page>
  );
}
