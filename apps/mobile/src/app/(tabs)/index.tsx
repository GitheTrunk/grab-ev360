import { router } from 'expo-router';
import { money } from '@ev360/shared';
import { Button, Card, Detail, Label, Page, Photo } from '@/components/ui';
import { nextAction, nextStep } from '@/features/journey';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Home() {
  const { t } = useLocale();
  const { view } = useDriver();
  const { driver, ev, evs, cap } = view;
  const choice = ev ?? evs.find(vehicle => vehicle.type === driver.type);
  return (
    <Page title={t('Hello, {name}', { name: driver.name })}>
      <Card>
        <Detail label={t('Your vehicle')} value={driver.old_vehicle + ' · ' + driver.old_year} />
        <Detail label={t('Average daily earnings')} value={money(driver.earn_day, true)} />
        <Detail label={t('Daily payment limit')} value={money(cap, true)} />
      </Card>
      <Card highlight>
        <Photo type={choice?.type ?? driver.type} />
        {choice && <>
          <Label tone="heading">{choice.model}</Label>
          <Label>{t('Estimated saving')}</Label>
          <Label tone="title">{money(choice.savings.save_month) + t('/month')}</Label>
        </>}
        <Button onPress={() => router.push(nextStep(driver.stage))}>{t(nextAction[driver.stage])}</Button>
      </Card>
      <Button secondary onPress={() => router.push('/trials')}>{t('Free trials')}</Button>
    </Page>
  );
}
