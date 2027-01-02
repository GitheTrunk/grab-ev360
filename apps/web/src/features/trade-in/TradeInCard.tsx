import type { VType } from '@ev360/contracts';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export interface OldVehicle { type: VType; name: string; year: number; plate?: string; km_day: number | null; fuel_month: number | null; estimate: { from: number; to: number } | null }

/** The vehicle the driver trades in, as the driver app knows it. The value is an estimate until the dealer checks it. */
export function TradeInCard({ vehicle: v }: { vehicle: OldVehicle }) {
  const t = useT();
  return (
    <Card pad="none">
      <img src={art.old[v.type]} alt="" className="aspect-[2/1] w-full bg-mint object-cover" />
      <div className="flex flex-col gap-3 p-4">
        <div><h2 className="type-h2">{v.name}, {v.year}</h2>{v.plate && <p className="text-text-2">{t('Plate {plate}, from your driver account', { plate: v.plate })}</p>}</div>
        <Separator />
        <SummaryList>
          {v.km_day !== null && <SummaryRow label={t('You drive')} value={t('{n} km a day', { n: v.km_day })} />}
          {v.fuel_month !== null && <SummaryRow label={t('Petrol and service')} value={t('{amount} a month', { amount: money(v.fuel_month) })} />}
          {v.estimate && <SummaryRow total label={t('Estimated value')} value={v.estimate.from === v.estimate.to ? t('About {amount}', { amount: money(v.estimate.from) }) : t('{from} to {to}', { from: money(v.estimate.from), to: money(v.estimate.to) })} />}
        </SummaryList>
        <p className="type-body text-text-2">{t('The dealer checks your vehicle and confirms the value.')}</p>
      </div>
    </Card>
  );
}
