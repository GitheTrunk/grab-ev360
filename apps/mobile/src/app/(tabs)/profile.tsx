import { router } from 'expo-router';
import { money } from '@ev360/shared';
import { Button, Card, Detail, Label, Page } from '@/components/ui';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Profile() {
  const { t } = useLocale();
  const { view, logout, busy } = useDriver();
  const { driver, usage } = view;
  return (
    <Page title={t('Profile')}>
      <Card>
        <Label tone="title">{driver.name}</Label>
        <Detail label={t('Your vehicle')} value={driver.old_vehicle + ' · ' + driver.old_year} />
        {usage && <Detail label={t('Daily distance')} value={t('about {n} km', { n: usage.km_day })} />}
        <Detail label={t('Trade in your vehicle')} value={driver.trade_in ? t('Yes') : t('No, I keep it')} />
        <Detail label={t('Daily payment limit')} value={money(view.cap, true)} />
        {driver.stage === 'new' && <Button onPress={() => router.push('/trade-in')}>{t('Edit details')}</Button>}
      </Card>
      <Button secondary onPress={() => router.push('/referrals')}>{t('Driver referrals')}</Button>
      <Button secondary disabled={busy} onPress={logout}>{t('Sign out')}</Button>
    </Page>
  );
}
