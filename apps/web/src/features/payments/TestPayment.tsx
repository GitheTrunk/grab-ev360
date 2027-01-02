import { useT } from '@/app/providers/Language';

/** No bank is connected, so a payment on this computer is only a test. The page must say so, or a driver believes that money moved. */
export function TestPayment({ pin }: { pin?: boolean }) {
  const t = useT();
  return <p className="text-center type-caption text-text-2">{t('Test payment. No real money moves.')}{pin && ' ' + t('PIN: {pin}', { pin: '246810' })}</p>;
}
