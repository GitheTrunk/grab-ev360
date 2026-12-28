import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, tone }: { children: ReactNode; className?: string; tone?: 'hero' | 'soft' }) {
  return (
    <div
      className={cx(
        'rounded-xl p-4 pop',
        tone === 'hero' ? 'bg-brand text-white' : tone === 'soft' ? 'bg-brand-light' : 'bg-white border border-line',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Button({ variant = 'primary', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'white' | 'danger' }) {
  return (
    <button
      {...p}
      className={cx(
        'min-h-11 rounded-xl px-4 py-2.5 font-semibold transition active:scale-[.98]',
        className?.includes('w-auto') ? 'shrink-0' : 'w-full',
        variant === 'primary' && 'bg-brand text-white hover:bg-brand-dark',
        variant === 'ghost' && 'bg-brand-light text-brand-dark hover:bg-[#d4f0e0]',
        variant === 'white' && 'bg-white text-brand-dark',
        variant === 'danger' && 'bg-white border border-alert text-alert',
        className,
      )}
    />
  );
}

export function Tag({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'sun' | 'red' | 'grey' | 'blue' }) {
  const t = {
    green: 'bg-brand-light text-brand-dark',
    sun: 'bg-sun-light text-sun-dark',
    red: 'bg-[#fde8e2] text-alert',
    grey: 'bg-paper text-mut',
    blue: 'bg-[#e4edfb] text-[#2a6fdb]',
  }[tone];
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', t)}>{children}</span>;
}

export function Row({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-3 py-1', className)}>
      <span className="text-mut">{label}</span>
      <b className="text-right whitespace-nowrap">{value}</b>
    </div>
  );
}

export function Meter({ pct, color = 'bg-brand', track = 'bg-paper' }: { pct: number; color?: string; track?: string }) {
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full', track)}>
      <div className={cx('h-full rounded-full transition-all duration-500', color)} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="rounded-xl bg-[#fde8e2] px-3 py-2 text-sm text-alert">{error}</div>;
}

/** A vehicle picture from public/vehicles: the green EV for its type, or the grey petrol one being traded in.
 * These are generated illustrations, not photos of a particular model. */
export function VehiclePhoto({ type, label, ev = true, className }: { type: '2W' | '3W' | '4W'; label?: string; ev?: boolean; className?: string }) {
  return (
    <figure className={cx('relative overflow-hidden rounded-xl', ev ? 'bg-[#e3f5ea]' : 'bg-[#e3f2ea]', className ?? 'h-40 w-full')}>
      <img src={`/vehicles/${ev ? 'ev' : 'old'}-${type.toLowerCase()}.jpg`} alt={label ?? ''} className="h-full w-full object-contain" />
      {label && <figcaption className="absolute bottom-1.5 left-2 rounded-md bg-white/90 px-1.5 text-[11px] font-semibold text-ink">{label}</figcaption>}
    </figure>
  );
}

/** Vehicle types in words. The codes 2W, 3W and 4W are ours, not the reader's. */
export const TYPE_NAME = { '2W': 'motorbikes', '3W': 'tuk-tuks', '4W': 'cars' } as const;
