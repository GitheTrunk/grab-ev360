import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Button, Card, Choice, Field, Label, Page, Photo, Row } from '@/components/ui';
import { useLocale } from '@/locales/locale';
import { useSession } from '@/services/DriverProvider';
import { vehicleTypes } from '@/features/journey';
import type { VType } from '@ev360/contracts';

export default function SignIn() {
  const { t } = useLocale();
  const { api, demo, login, busy, canSignIn, error } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [drivers, setDrivers] = useState<Awaited<ReturnType<typeof api.hostDrivers>>>();
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState<VType>('3W');
  const [id, setId] = useState('');
  useEffect(() => {
    if (!demo || !canSignIn) return;
    const controller = new AbortController();
    setDrivers(undefined);
    api.hostDrivers(controller.signal)
      .then(data => { if (!controller.signal.aborted) setDrivers(data); })
      .catch(() => { if (!controller.signal.aborted) setDrivers([]); });
    return () => controller.abort();
  }, [api, demo, canSignIn, attempt]);

  const matches = drivers?.filter(driver => driver.type === category);
  const selected = matches?.find(driver => driver.id === id) ?? matches?.[0];
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Page title={t('Grab EV360')}>
      <Photo />
      {!canSignIn ? (error ? null : <ActivityIndicator />) : demo ? <>
        <Label tone="title">{t('Choose a sample driver')}</Label>
        <Row>{vehicleTypes.map(type => (
          <Choice key={type} selected={type === category} onPress={() => setCategory(type)}>{t(type)}</Choice>
        ))}</Row>
        {!drivers ? <ActivityIndicator /> : !selected ? (
          <Button secondary onPress={() => setAttempt(value => value + 1)}>{t('No drivers found. Retry')}</Button>
        ) : <>
          <Card highlight>
            <Label tone="heading">{selected.name} · {selected.old_vehicle}</Label>
            <Label>{t('Share your profile, vehicle, trips and earnings with EV360 to estimate your savings.')}</Label>
            <Button busy={busy} onPress={() => login(selected.id)}>{t('Allow and open')}</Button>
          </Card>
          {matches?.map(driver => (
            <Choice key={driver.id} selected={driver === selected} onPress={() => setId(driver.id)}>
              {driver.name + ' · ' + driver.old_vehicle}
            </Choice>
          ))}
        </>}
      </> : <Card>
        <Label tone="title">{t('Driver sign-in')}</Label>
        <Field label={t('Email')} keyboardType="email-address" autoComplete="email" maxLength={254} value={email} onChangeText={setEmail} />
        {!!email && !validEmail && <Label tone="error">{t('Enter a valid email address.')}</Label>}
        <Field label={t('Password')} secureTextEntry autoComplete="current-password" maxLength={200} value={password} onChangeText={setPassword} />
        <Button busy={busy} disabled={!validEmail || !password}
          onPress={() => { login(email.trim(), password); setPassword(''); }}>
          {t('Sign in')}
        </Button>
      </Card>}
    </Page>
  );
}
