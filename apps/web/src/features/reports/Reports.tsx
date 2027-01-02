import { useState } from 'react';
import { addMonths } from '@ev360/shared';
import { api, dayToday, money, type VType } from '@/api';
import { useT } from '@/app/providers/Language';
import { ColumnChart, RowChart } from '@/components/ui/bar-chart';
import { Chip } from '@/components/ui/chip';
import { KpiCard } from '@/components/ui/kpi-card';
import { LoadState } from '@/components/ui/LoadState';
import { SectionHeader } from '@/components/ui/section-header';
import { TYPE_NAME } from '@/components/vehicleTypes';
import { useLive } from '@/hooks/useLive';
import { formatDate } from '@/lib/dates';

const PERIODS = [[3, '3 months'], [6, '6 months'], [12, '12 months']] as const;
const KINDS: VType[] = ['2W', '3W', '4W'];

/** Charts for staff. The API counts the real records, so an empty month is really empty. */
export function Reports() {
  const t = useT();
  const [months, setMonths] = useState<number>(6);
  const [type, setType] = useState<VType>();
  const from = addMonths(dayToday().slice(0, 8) + '01', 1 - months);
  const live = useLive((signal) => api.report({ from, type }, signal), 30_000, `${from}:${type}`);
  const r = live.data;
  const name = (month: string, options: Intl.DateTimeFormatOptions) => formatDate(month + '-01T00:00:00Z', { ...options, timeZone: 'UTC' });
  const over = (key: 'trade_ins' | 'handovers' | 'collected') => r!.months.map((m) => ({ label: name(m.month, { month: 'short' }) + (months > 11 && m.month.endsWith('-01') ? ' ' + m.month.slice(2, 4) : ''), full: name(m.month, { month: 'long', year: 'numeric' }), value: m[key] }));
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-40"><SectionHeader>{t('Reports')}</SectionHeader></div>
        <div role="group" aria-label={t('Period')} className="flex flex-wrap gap-2">{PERIODS.map(([n, label]) => <Chip key={n} selected={months === n} onClick={() => setMonths(n)}>{t(label)}</Chip>)}</div>
        <div role="group" aria-label={t('Vehicle type')} className="flex flex-wrap gap-2"><Chip selected={!type} onClick={() => setType(undefined)}>{t('All')}</Chip>{KINDS.map((x) => <Chip key={x} selected={type === x} onClick={() => setType(x)}>{t(TYPE_NAME[x])}</Chip>)}</div>
      </div>
      {!r ? <LoadState error={live.error} retry={live.refresh} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            <KpiCard label={t('Lent in all')} value={money(r.totals.borrowed)} note={t('{n} loans', { n: r.loans.length })} />
            <KpiCard label={t('Still owed')} value={money(r.totals.outstanding)} note={t('Principal, today')} />
            <KpiCard label={t('Paid back')} value={money(r.totals.collected)} note={t('In this period')} />
            <KpiCard label={t('Loans with a late payment')} value={r.totals.late} note={t('After the extra days')} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2 xl:gap-6">
            <ColumnChart title={t('Trade-ins each month')} bars={over('trade_ins')} />
            <ColumnChart title={t('Money paid back each month')} bars={over('collected')} format={(n) => money(n)} />
            <ColumnChart title={t('EVs handed over each month')} bars={over('handovers')} />
            <RowChart title={t('Trade-ins by vehicle type')} bars={r.types.map((x) => ({ label: t(TYPE_NAME[x.type]), value: x.trade_ins }))} />
          </div>
        </>
      )}
    </section>
  );
}
