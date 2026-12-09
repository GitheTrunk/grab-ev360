import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, tone }: { children: ReactNode; className?: string; tone?: 'hero' | 'soft' }) {
  return (
    <div
      className={cx(
        'rounded-2xl p-4 pop',
        tone === 'hero' ? 'bg-grab text-white' : tone === 'soft' ? 'bg-grab-light' : 'bg-white border border-line',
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
        variant === 'primary' && 'bg-grab text-white hover:bg-grab-dark',
        variant === 'ghost' && 'bg-grab-light text-grab-dark hover:bg-[#d4f0e0]',
        variant === 'white' && 'bg-white text-grab-dark',
        variant === 'danger' && 'bg-white border border-alert text-alert',
        className,
      )}
    />
  );
}

export function Tag({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'sun' | 'red' | 'grey' | 'blue' }) {
  const t = {
    green: 'bg-grab-light text-grab-dark',
    sun: 'bg-sun text-ink',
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
      <b className="text-right">{value}</b>
    </div>
  );
}

export function Meter({ pct, color = 'bg-grab', track = 'bg-paper' }: { pct: number; color?: string; track?: string }) {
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

export function Battery({ pct }: { pct: number }) {
  const c = pct >= 90 ? 'bg-grab' : pct >= 80 ? 'bg-sun' : 'bg-alert';
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
      <span className="relative inline-block h-3 w-6 rounded-[3px] border-2 border-ink/70 after:absolute after:-right-[4px] after:top-[2px] after:h-1 after:w-[2px] after:bg-ink/70">
        <span className={cx('absolute inset-y-0 left-0', c)} style={{ width: `${pct}%` }} />
      </span>
      {pct}%
    </span>
  );
}

export function Vehicle({ type, color = '#00b14f', size = 64 }: { type: '2W' | '3W' | '4W'; color?: string; size?: number }) {
  const h = (size * 40) / 64;
  if (type === '2W')
    return (
      <svg viewBox="0 0 64 40" width={size} height={h} aria-hidden="true">
        <path d="M18 26 L30 14 H42 L48 26" stroke={color} strokeWidth="5" fill="none" strokeLinecap="round" />
        <rect x="34" y="8" width="12" height="5" rx="2" fill={color} />
        <circle cx="14" cy="28" r="7" fill="#17201a" /><circle cx="50" cy="28" r="7" fill="#17201a" />
      </svg>
    );
  if (type === '3W')
    return (
      <svg viewBox="0 0 64 40" width={size} height={h} aria-hidden="true">
        <path d="M8 28 V12 Q8 6 14 6 H40 Q50 6 54 16 L58 28 Z" fill={color} />
        <rect x="14" y="10" width="14" height="10" rx="2" fill="#fff" opacity=".7" />
        <circle cx="16" cy="30" r="6" fill="#17201a" /><circle cx="48" cy="30" r="6" fill="#17201a" />
      </svg>
    );
  return (
    <svg viewBox="0 0 64 40" width={size} height={h} aria-hidden="true">
      <path d="M4 28 V20 Q4 16 8 15 L16 8 Q18 6 22 6 H40 Q44 6 47 9 L54 15 Q60 16 60 22 V28 Z" fill={color} />
      <path d="M19 10 H30 V16 H14 Z M33 10 H42 L48 16 H33 Z" fill="#fff" opacity=".7" />
      <circle cx="16" cy="30" r="6" fill="#17201a" /><circle cx="48" cy="30" r="6" fill="#17201a" />
    </svg>
  );
}
