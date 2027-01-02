import { Clock } from '@/assets/icons';
import { useEffect, useState, type ReactNode } from 'react';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { Notice } from '@/components/ui/notice';
import { KhqrCard } from '@/components/ui/khqr-card';

const secondsTo = (at: number) => Math.max(0, Math.round((at - Date.now()) / 1000));

function useCountdown(expiresAt: string) {
  const at = Date.parse(expiresAt);
  const [left, setLeft] = useState(() => secondsTo(at));
  useEffect(() => {
    setLeft(secondsTo(at));
    const timer = setInterval(() => setLeft(secondsTo(at)), 1000);
    return () => clearInterval(timer);
  }, [at]);
  return left;
}

/** The Figma KHQR card with a clock. When the time is over, the code goes grey. */
export function PaymentCode({ payee, amount, reference, expiresAt, code }: { payee: string; amount: number; reference: string; expiresAt: string; code?: ReactNode }) {
  const t = useT();
  const left = useCountdown(expiresAt);
  const over = left === 0;
  return (
    <div className="flex flex-col items-center gap-4">
      <KhqrCard name={payee} amount={money(amount, true)} reference={reference} expired={over} code={code} />
      {over
        ? <Notice tone="error" className="w-full">{t('This code stopped working. No money was taken.')}</Notice>
        : <p className="type-body-strong flex items-center gap-2"><Clock aria-hidden className="size-5 text-text-2" />{t('This code works for {time}', { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` })}</p>}
    </div>
  );
}
