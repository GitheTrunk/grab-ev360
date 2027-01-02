import { day } from '@/api';
import { useT } from '@/app/providers/Language';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card } from '@/components/ui/card';

/** Asking for more days before the payment day. left is how many times the driver can still do this. */
export function MoreTime({ from, to, left }: { from: string; to: string; left: number }) {
  const t = useT();
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="type-h1">{t('Move this payment by {n} days', { n: days })}</h2>
      <Card><SummaryList><SummaryRow label={t('Old date')} value={day(from)} /><SummaryRow total label={t('New date')} value={day(to)} /><SummaryRow label={t('Extra fee')} value="$0" /></SummaryList></Card>
      <p className="text-text-2">{t('You can do this {n} more times this year. Ask before the payment day.', { n: left })}</p>
      <p className="type-caption text-text-2">{t('EV360 and the lender have to agree on this rule.')}</p>
    </div>
  );
}
