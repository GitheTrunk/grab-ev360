import { Redirect } from 'expo-router';
import { useState } from 'react';
import type { DriverOffer } from '@ev360/contracts';
import { Button, Card, Label, Page } from '@/components/ui';
import { declineReason, sameOffer } from '@/features/journey';
import { PlanSummary } from '@/features/PlanSummary';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Offers() {
  const { t } = useLocale();
  const { view, api, update, busy, refresh } = useDriver();
  const [decision, setDecision] = useState<{ offer: DriverOffer; accept: boolean }>();
  const [declined, setDeclined] = useState(false);
  if (view.driver.stage === 'accepted' || view.driver.stage === 'handover') return <Redirect href="/handover" />;
  if (view.driver.stage !== 'requested') return <Redirect href="/applications" />;
  const offers = view.offers.filter(offer => offer.status === 'sent');
  const unchanged = decision && offers.some(current => sameOffer(decision.offer, current));

  async function confirmDecision() {
    if (!decision || !unchanged) return;
    const { offer, accept } = decision;
    const ok = await update(() => accept ? api.acceptOffer(offer.id, offer) : api.declineOffer(offer.id));
    setDeclined(ok && !accept);
    setDecision(undefined);
  }

  return (
    <Page title={t('Offers')} back>
      {declined && <Label tone="heading">{t('Offer declined.')}</Label>}
      {decision && !unchanged && <Label tone="error">{t('This offer has changed. Check the latest details.')}</Label>}
      {!offers.length && <Label>{view.all_declined ? t('No dealers can make an offer.') :
        t('Waiting for dealers. Their offers will appear here.')}</Label>}
      {offers.map(offer => (
        <Card key={offer.id}>
          <Label tone="heading">{offer.dealer} · {offer.ev_model}</Label>
          <PlanSummary plan={offer} />
          {!offer.affordable && <Label tone="error">{t('This offer is above your limit.')}</Label>}
          {decision?.offer.id === offer.id && unchanged ? (
            <Card highlight>
              <Label tone="heading">{decision.accept ? t('Review this offer') : t('Decline this offer?')}</Label>
              <Label>{decision.accept ? t('Accepting closes your request and declines all other offers.')
                : t('This offer will be removed from your choices.')}</Label>
              <Button busy={busy} onPress={confirmDecision}>
                {decision.accept ? t('Confirm acceptance') : t('Confirm decline')}
              </Button>
              <Button secondary disabled={busy} onPress={() => setDecision(undefined)}>{t('Go back')}</Button>
            </Card>
          ) : <>
            <Button disabled={busy || !offer.affordable} onPress={() => {
              setDeclined(false);
              setDecision({ offer, accept: true });
            }}>{t('Accept offer')}</Button>
            <Button secondary disabled={busy} onPress={() => {
              setDeclined(false);
              setDecision({ offer, accept: false });
            }}>{t('Decline offer')}</Button>
          </>}
        </Card>
      ))}
      {view.declines.map((decline, index) => (
        <Label key={index}>{t('{dealer} declined', { dealer: decline.dealer })} · {t(declineReason[decline.reason])} {decline.note}</Label>
      ))}
      <Button secondary onPress={refresh}>{t('Refresh')}</Button>
    </Page>
  );
}
