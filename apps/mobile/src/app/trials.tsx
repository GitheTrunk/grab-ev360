import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Card, Choice, Label, Page, Row } from '@/components/ui';
import { Appointment } from '@/features/Appointment';
import { trialUnits } from '@/features/journey';
import { useTrials } from '@/features/useTrials';
import { useLocale } from '@/locales/locale';
import { useDriver } from '@/services/DriverProvider';

export default function Trials() {
  const { t, date } = useLocale();
  const { ev } = useLocalSearchParams<{ ev?: string }>();
  const { api } = useDriver();
  const { view, error, refresh, saving, save } = useTrials();
  const [selected, setSelected] = useState('');
  const [duration, setDuration] = useState(60);
  const [confirmed, setConfirmed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const filtered = !!ev && !showAll;
  const units = trialUnits(view?.units ?? [], filtered ? ev : undefined);
  const unit = units.find(item => item.id === selected) ?? units[0];

  async function book(start: Date) {
    if (!unit) return;
    const end = new Date(start.getTime() + duration * 60_000);
    const success = await save(
      () => api.bookTrial(unit.id, start.toISOString(), end.toISOString()),
      'Could not book this time. Refresh or try another time.',
    );
    setConfirmed(success);
  }

  return (
    <Page title={t('Free trials')} back refresh={refresh}>
      {!view && !error && <ActivityIndicator />}
      {confirmed && <Card highlight><Label tone="heading">{t('Your test drive is confirmed.')}</Label></Card>}
      {view?.bookings.length ? <Card>
        <Label tone="heading">{t('Confirmed test drives')}</Label>
        {view.bookings.map(booking => {
          const vehicle = view.units.find(item => item.id === booking.unitId);
          return <Card key={booking.id}>
            {vehicle && <Label>{vehicle.model} · {vehicle.dealer} · {vehicle.serial}</Label>}
            <Label>{date(booking.start, true)} – {date(booking.end, true)}</Label>
          </Card>;
        })}
      </Card> : null}
      {view && !unit && <Label>{filtered ? t('No test vehicle is available for this model.') :
        t('No vehicles are available for a test drive yet.')}</Label>}
      {view && filtered && !confirmed && view.units.length > units.length &&
        <Button secondary disabled={saving} onPress={() => setShowAll(true)}>{t('Show all test vehicles')}</Button>}
      {view && unit && !confirmed && <>
        <Card>
          <Label tone="heading">{t('Vehicle and dealer')}</Label>
          {units.map(item => <Choice key={item.id} selected={item.id === unit.id}
            onPress={() => setSelected(item.id)}>{item.model + ' · ' + item.dealer + ' · ' + item.serial}</Choice>)}
          <Label>{t('Duration in minutes')}</Label>
          <Row>{[30, 60, 90, 120].map(value => <Choice key={value} selected={duration === value}
            onPress={() => setDuration(value)}>{String(value)}</Choice>)}</Row>
        </Card>
        <Appointment busy={saving} submit={book} label={t('Book test drive')} />
      </>}
      {error && <Card>
        <Label tone="error">{t(error)}</Label>
        <Button secondary onPress={refresh}>{t('Refresh')}</Button>
      </Card>}
    </Page>
  );
}
