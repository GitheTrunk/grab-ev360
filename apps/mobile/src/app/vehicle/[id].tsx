import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { money } from '@ev360/shared';
import { Button, Card, Choice, Detail, Label, Page, Photo, Row } from '@/components/ui';
import { PlanSummary } from '@/features/PlanSummary';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Vehicle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useLocale();
  const { view, update, api, busy } = useDriver();
  const [product, setProduct] = useState<string | null>();
  const ev = view.evs.find(item => item.id === id);
  if (!ev) return <Page title={t('EVs')} back><Label>{t('Vehicle unavailable.')}</Label></Page>;
  const plan = ev.options.find(item => item.product_id === product) ?? ev.plan;
  return (
    <Page title={ev.model} back>
      <Photo type={ev.type} />
      <Card>
        <Detail label={t('Petrol')} value={money(ev.savings.fuel_month) + t('/month')} />
        <Detail label={t('Electric')} value={money(ev.savings.ev_month) + t('/month')} />
        <Detail label={t('Estimated saving')} value={money(ev.savings.save_month) + t('/month')} />
        {ev.covers_day === false && <Label tone="error">{t('This range is shorter than your usual day.')}</Label>}
      </Card>
      {plan ? <Card highlight>
        <Label tone="heading">{t('Estimated repayment plan')}</Label>
        {ev.options.length > 1 && <Row>{ev.options.map(option => (
          <Choice key={option.product_id} selected={option.product_id === plan.product_id}
            onPress={() => setProduct(option.product_id)}>{t('{n}% down', { n: option.min_down_pct })}</Choice>
        ))}</Row>}
        <PlanSummary plan={plan} />
        {view.driver.stage === 'new' ? <Button busy={busy} onPress={async () => {
          if (await update(() => api.requestOffers(ev.id, plan.product_id ?? undefined))) router.replace('/applications');
        }}>{plan.fits ? t('Send to dealers') : t('Ask dealers for a better price')}</Button> :
          <Button onPress={() => router.replace('/applications')}>{t('See my request')}</Button>}
      </Card> : <Label>{t('No repayment plan is available for this EV.')}</Label>}
      <Button secondary onPress={() => router.push({ pathname: '/trials', params: { ev: id } })}>{t('Free trials')}</Button>
    </Page>
  );
}
