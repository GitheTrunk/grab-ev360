import { useState } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

export interface Bar { label: string; /** The whole words for the tooltip, such as "January 2027". */ full?: string; value: number }
interface Props { title: string; bars: Bar[]; format?: (n: number) => string; empty?: string; className?: string }

/** A round number at or above the highest bar, so the lines have plain values. */
function niceTop(max: number) {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= max)!;
}

function Frame({ title, bars, format, children, className }: Required<Pick<Props, 'title' | 'bars' | 'format'>> & { children: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <figure data-slot="bar-chart" className={cn('flex min-w-0 flex-col gap-4 rounded-card border border-border bg-surface p-4 md:p-6', className)}>
      <figcaption className="type-h3">{title}</figcaption>
      {children}
      <details className="type-caption text-text-2">
        <summary className="w-fit cursor-pointer underline-offset-4 hover:underline">{t('Show the numbers')}</summary>
        <table className="mt-2 w-full"><tbody>{bars.map((b) => <tr key={b.label}><th scope="row" className="py-1 text-left font-normal">{b.full ?? b.label}</th><td className="py-1 text-right tabular-nums">{format(b.value)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

/** Columns over time. One measure and one color, so it needs no legend: the title names it. */
export function ColumnChart({ title, bars, format = String, empty, className }: Props) {
  const t = useT();
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(...bars.map((b) => b.value), 0);
  const top = niceTop(max);
  // With many months only some labels fit.
  const every = Math.ceil(bars.length / 6);
  return (
    <Frame title={title} bars={bars} format={format} className={className}>
      {max === 0 ? <p className="type-body grid h-44 place-items-center rounded-field bg-bg px-4 text-center text-text-2">{empty ?? t('Nothing in this period yet')}</p> : (
        <div className="flex gap-2">
          <div aria-hidden className="type-caption flex h-44 shrink-0 flex-col justify-between text-right text-text-2 tabular-nums">{[top, top / 2, 0].map((n) => <span key={n} className="-my-2 leading-4">{format(n)}</span>)}</div>
          <div className="min-w-0 flex-1">
            <div className="relative h-44">
              <div aria-hidden className="absolute inset-0 flex flex-col justify-between">{[0, 1, 2].map((n) => <span key={n} className="h-px bg-border" />)}</div>
              <div className="absolute inset-0 flex items-end">
                {bars.map((b, i) => (
                  <button key={b.label} type="button" aria-label={`${b.full ?? b.label}: ${format(b.value)}`} onPointerEnter={() => setOn(i)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(i)} onBlur={() => setOn(null)}
                    className="relative flex h-full min-w-0 flex-1 items-end justify-center outline-offset-2">
                    <span className={cn('w-3/5 max-w-10 rounded-t-sm bg-chart', on !== null && on !== i && 'opacity-50')} style={{ height: (b.value / top) * 100 + '%' }} />
                    {on === i && <span className={cn('type-caption-strong pointer-events-none absolute bottom-full z-10 mb-1 rounded-field bg-text px-2 py-1 whitespace-nowrap text-surface', i === 0 ? 'left-0' : i === bars.length - 1 && 'right-0')}>{b.full ?? b.label}: {format(b.value)}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div aria-hidden className="type-caption flex pt-2 text-text-2">{bars.map((b, i) => <span key={b.label} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 ? b.label : ''}</span>)}</div>
          </div>
        </div>
      )}
    </Frame>
  );
}

/** Lines with their number, for a few kinds next to each other. */
export function RowChart({ title, bars, format = String, className }: Props) {
  const top = Math.max(...bars.map((b) => b.value), 1);
  return (
    <Frame title={title} bars={bars} format={format} className={className}>
      <ul className="flex flex-col gap-4">
        {bars.map((b) => (
          <li key={b.label} className="flex flex-col gap-1.5">
            <span className="type-body flex justify-between gap-3"><span>{b.label}</span><b className="type-body-strong tabular-nums">{format(b.value)}</b></span>
            <span aria-hidden className="h-3 rounded-r-sm bg-chart" style={{ width: (b.value / top) * 100 + '%', minWidth: b.value ? 4 : 0 }} />
          </li>
        ))}
      </ul>
    </Frame>
  );
}
