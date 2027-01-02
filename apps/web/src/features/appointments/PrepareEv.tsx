import { useState } from 'react';
import { dateTime } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckboxRow } from '@/components/ui/checkbox';

/** Before the pickup. The button stays off until everything is ready, so the driver does not come for nothing. */
export function PrepareEv({ at, tradeIn, busy, onReady }: { at: string; tradeIn: boolean; busy?: boolean; onReady: () => void }) {
  const t = useT();
  const checks = ['The battery is full and works', 'The model and color are right', 'The keys and papers are here', ...(tradeIn ? ['You can take the old vehicle and its papers'] : [])];
  const [ticked, setTicked] = useState<string[]>([]);
  return (
    <Card pad="wide">
      <div><CardTitle className="type-h2">{t('Prepare the EV')}</CardTitle><p className="text-text-2">{t('The driver comes on {time}.', { time: dateTime(at) })}</p></div>
      <div>{checks.map((text) => <CheckboxRow key={text} checked={ticked.includes(text)} disabled={busy} onChange={(on) => setTicked(on ? [...ticked, text] : ticked.filter((x) => x !== text))}>{t(text)}</CheckboxRow>)}</div>
      <div className="flex justify-end"><Button size="m" busy={busy} disabled={ticked.length < checks.length} onClick={onReady}>{t('EV is ready')}</Button></div>
    </Card>
  );
}
