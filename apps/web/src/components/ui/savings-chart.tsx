import { useState } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

type Props = { ev: string; /** Dollars a month. */ petrol: number; /** Dollars a month. */ electric: number; swap?: boolean; note?: string; defaultView?: 'month' | 'year' };
const W = 280, H = 132, END = W - 6;
/** $130 and $58.50. digits 0 rounds to whole dollars. */
const dollars = (n: number, digits = 0) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : digits, maximumFractionDigits: digits });

/** Figma "Savings chart". Year: the running total of petrol and electricity. Month: two bars on one scale. */
export function SavingsChart({ ev, petrol, electric, swap, note, defaultView = 'year' }: Props) {
  const t = useT();
  const [view, setView] = useState(defaultView);
  const year = view === 'year';
  const a = petrol * (year ? 12 : 1), b = Math.round(electric * (year ? 12 : 1) * 100) / 100, top = Math.max(a, b, 1);
  const y = (v: number) => 6 + (H - 12) * (1 - v / top);
  const lines = [{ label: t('Petrol now'), value: a, text: 'bg-ribbon' }, { label: t(swap ? 'Battery swaps' : 'Electricity'), value: b, text: 'bg-chart' }];
  // The two labels at the end of the lines never touch.
  const gap = Math.max(28, Math.min(104, Math.round(y(b) - 8)));
  return (
    <section data-slot="savings-chart" className="flex flex-col gap-3 rounded-card bg-surface p-4 border border-border">
      <div className="flex items-center gap-2">
        <h3 className="type-h3 min-w-0 flex-1">{t('Your fuel savings')}</h3>
        <div role="group" aria-label={t('Show')} className="flex rounded-full bg-disabled p-0.5">
          {(['month', 'year'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('min-h-8 rounded-full px-3', view === v ? 'type-caption-strong bg-surface text-forest' : 'type-caption-medium text-text-2')}>{v === 'month' ? t('Month') : t('Year')}</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="flex items-center gap-2"><span className="type-figure">{dollars(a - b, year ? 0 : 2)}</span><span className="type-body text-text-2">{t(year ? 'saved in a year' : 'saved a month')}</span></p>
        <p className="type-body text-text-2">{ev}</p>
      </div>
      {year ? (
        <>
          <div className="flex gap-4">{lines.map((line) => <span key={line.label} className="type-caption flex items-center gap-1.5 text-text-2"><span aria-hidden className={cn('size-2.5 rounded-full', line.text)} />{line.label}</span>)}</div>
          <div className="flex gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <svg role="img" aria-label={lines.map((line) => `${line.label} ${dollars(line.value)}`).join(', ')} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-33 w-full">
                {[0, 0.5, 1].map((q) => <path key={q} d={`M0 ${y(top * q)}H${W}`} className="stroke-border" strokeWidth="1" fill="none" />)}
                <path d={`M0 ${y(0)}L${END} ${y(a)}L${END} ${y(b)}Z`} className="fill-chart" fillOpacity="0.12" />
                <path d={`M0 ${y(0)}L${END} ${y(a)}`} className="stroke-ribbon" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d={`M0 ${y(0)}L${END} ${y(b)}`} className="stroke-chart" strokeWidth="3" fill="none" strokeLinecap="round" />
                <circle cx={END} cy={y(a)} r="5" className="fill-ribbon stroke-surface" strokeWidth="2" />
                <circle cx={END} cy={y(b)} r="5" className="fill-chart stroke-surface" strokeWidth="2" />
              </svg>
              <div aria-hidden className="type-caption flex justify-between text-text-2"><span>{t('Jan')}</span><span>{t('Jun')}</span><span>{t('Dec')}</span></div>
            </div>
            <div aria-hidden className="type-caption-strong h-33 shrink-0"><p className="leading-4">{dollars(a)}</p><p className="leading-4" style={{ marginTop: gap - 16 }}>{dollars(b)}</p></div>
          </div>
        </>
      ) : lines.map((line) => (
        <div key={line.label} className="flex flex-col gap-1.5">
          <p className="flex gap-2"><span className="type-body min-w-0 flex-1">{line.label}</span><span className="type-body-strong">{dollars(line.value, 2)}</span></p>
          <div aria-hidden className={cn('h-5 min-w-3 rounded-r-sm', line.text)} style={{ width: (line.value / top) * 100 + '%' }} />
        </div>
      ))}
      {note && <p className="type-caption text-text-2">{note}</p>}
    </section>
  );
}
