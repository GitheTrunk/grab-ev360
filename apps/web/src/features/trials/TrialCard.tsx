import type { VType } from '@ev360/contracts';
import { dateTime, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card, CardTitle } from '@/components/ui/card';

/** A free trial before the driver decides: when, where and what it costs. */
export function TrialCard({ type, model, start, end, place }: { type: VType; model: string; start: string; end: string; place: string }) {
  const t = useT();
  return (
    <Card pad="none">
      <img src={art.ev[type]} alt="" className="aspect-video w-full bg-mint object-cover" />
      <div className="flex flex-col gap-3 p-4">
        <h2 className="type-h2">{t('Try the {model} free', { model })}</h2>
        <SummaryList>
          <SummaryRow label={t('Start')} value={dateTime(start)} />
          <SummaryRow label={t('Give it back')} value={dateTime(end)} />
          <SummaryRow label={t('Where')} value={place} />
          <SummaryRow total label={t('You pay')} value="$0" />
        </SummaryList>
      </div>
    </Card>
  );
}

/** After the trial: what the driver really used, next to what petrol would cost. */
export function TrialResult({ km, energy, petrol }: { km: number; energy: number; petrol: number }) {
  const t = useT();
  return (
    <Card>
      <CardTitle>{t('Your free trial')}</CardTitle>
      <SummaryList>
        <SummaryRow label={t('You drove')} value={t('{n} km', { n: km })} />
        <SummaryRow label={t('EV charging or swaps')} value={money(energy, true)} />
        <SummaryRow label={t('Petrol would cost')} value={money(petrol, true)} />
        <SummaryRow total label={t('You saved')} value={money(Math.max(0, petrol - energy), true)} />
      </SummaryList>
    </Card>
  );
}
