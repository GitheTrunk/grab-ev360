import { useState } from 'react';
import { router } from 'expo-router';
import { money } from '@ev360/shared';
import type { VType } from '@ev360/contracts';
import { Button, Card, Choice, Detail, Label, Page, Photo, Row } from '@/components/ui';
import { vehicleTypes } from '@/features/journey';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Marketplace() {
  const { t } = useLocale();
  const { view } = useDriver();
  const [category, setCategory] = useState<VType>(view.driver.type);
  const vehicles = view.evs.filter(ev => ev.type === category);
  return (
    <Page title={t('Choose your EV')}>
      <Row>{vehicleTypes.map(type => (
        <Choice key={type} selected={type === category} onPress={() => setCategory(type)}>{t(type)}</Choice>
      ))}</Row>
      {!vehicles.length && <Label>{t('No vehicles in stock for this type.')}</Label>}
      {vehicles.map(ev => (
        <Card key={ev.id}>
          <Photo type={ev.type} />
          <Label tone="heading">{ev.model}</Label>
          <Detail label={t('Price')} value={money(ev.price)} />
          <Detail label={t('Range')} value={t('about {n} km', { n: ev.range_km })} />
          <Detail label={t('Estimated saving')} value={money(ev.savings.save_month) + t('/month')} />
          <Button onPress={() => router.push({ pathname: '/vehicle/[id]', params: { id: ev.id } })}>
            {t('See repayment plan')}
          </Button>
        </Card>
      ))}
    </Page>
  );
}
