import { useEffect, useState } from 'react';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { WaitScreen } from '@/components/common/WaitScreen';
import { Button } from '@/components/ui/button';
import { DriverPage } from '@/layouts/DriverPage';
import { TestPayment } from './TestPayment';
import { PaymentCode } from './PaymentCode';
import { PinPad } from './PinPad';
import { PayMethods, type PayMethod } from './SafePayment';

export type PayInput = { method: 'pin' | 'khqr'; pin?: string };
interface Props {
  title: string;
  amount: number;
  what: string;
  note?: string;
  error: string | null;
  back: () => void;
  /** true when the API took the payment. The page then moves on by itself. */
  pay: (input: PayInput) => Promise<boolean>;
}

const LONG_ENOUGH = 900; // so the page does not flash
const CODE_LIFE = 600_000;

/** One way to pay for everything: pick a method, confirm, wait for the answer. No bank is connected, so it says it is a demo. */
export function PayFlow({ title, amount, what, note, error, back, pay }: Props) {
  const t = useT();
  const [method, setMethod] = useState<PayMethod>('earnings');
  const [step, setStep] = useState<'method' | 'confirm' | 'checking'>('method');
  const [until, setUntil] = useState('');
  const [reference] = useState(() => 'EV-PAY-' + Math.random().toString(36).slice(2, 8).toUpperCase());
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  async function confirm(input: PayInput) {
    setStep('checking');
    const [ok] = await Promise.all([pay(input), new Promise((done) => setTimeout(done, LONG_ENOUGH))]);
    if (!ok) setStep('confirm');
  }
  const demo = <TestPayment pin={method === 'earnings'} />;

  if (step === 'checking') {
    return <DriverPage title={title} error={null}><WaitScreen title={t('Checking your payment')} text={t('Please keep this page open.')} /></DriverPage>;
  }
  if (step === 'method') {
    return (
      <DriverPage title={title} back={back} error={error} actions={<Button onClick={() => { setUntil(new Date(Date.now() + CODE_LIFE).toISOString()); setStep('confirm'); }}>{t(method === 'khqr' ? 'Show my KHQR code' : 'Continue')}</Button>}>
        <PayMethods amount={amount} what={what} note={note} value={method} onChange={setMethod} />
      </DriverPage>
    );
  }
  if (method === 'earnings') {
    return (
      <DriverPage title={title} back={() => setStep('method')} error={null}>
        <div className="text-center"><p className="text-text-2">{what}</p><p className="type-figure text-forest tabular-nums">{money(amount, true)}</p></div>
        <PinPad label={t('Pay {amount}', { amount: money(amount, true) })} onSubmit={(pin) => void confirm({ method: 'pin', pin })} />
        {demo}
      </DriverPage>
    );
  }
  return (
    <DriverPage title={title} back={() => setStep('method')} error={error} actions={<Button onClick={() => void confirm({ method: 'khqr' })}>{t('I paid in my bank app')}</Button>}>
      <PaymentCode payee="EV360 Payments" amount={amount} reference={reference} expiresAt={until} />
      {demo}
    </DriverPage>
  );
}
