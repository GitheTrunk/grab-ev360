import { useState } from 'react';
import { Button, Card, Choice, Label, Row } from '@/components/ui';
import { useLocale } from '@/locales/locale';
import { startAt } from './journey';

export function Appointment({ label, submit, busy }: {
  label: string; submit: (at: Date) => void; busy: boolean;
}) {
  const { t, date } = useLocale();
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(9);
  const at = startAt(day, hour);
  return <Card>
    <Label tone="heading">{t('Local time')}</Label>
    <Row>{[1, 2, 3, 4, 5, 6, 7].map(value => {
      const candidate = startAt(value, hour);
      return <Choice key={value} selected={day === value} onPress={() => setDay(value)}>
        {candidate.getDate() + '/' + (candidate.getMonth() + 1)}
      </Choice>;
    })}</Row>
    <Row>{[9, 10, 11, 13, 14, 15, 16].map(value =>
      <Choice key={value} selected={hour === value} onPress={() => setHour(value)}>{value + ':00'}</Choice>
    )}</Row>
    <Label>{date(at.toISOString(), true)}</Label>
    <Button busy={busy} onPress={() => submit(at)}>{label}</Button>
  </Card>;
}
