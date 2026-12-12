import type { ButtonHTMLAttributes, ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, tone }: { children: ReactNode; className?: string; tone?: 'hero' | 'soft' }) {
  return (
    <div
      className={cx(
        'rounded-xl p-4 pop',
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

/** A titled column that fills the height it is given on wide screens and scrolls inside itself. */
export function Panel({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col gap-2 lg:min-h-0', className)}>
      <div className="flex shrink-0 items-end justify-between gap-2">
        <h2 className="text-base font-bold leading-tight">{title}</h2>
        {aside}
      </div>
      <div className="scroll-thin space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1">{children}</div>
    </section>
  );
}

export function Tag({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'sun' | 'red' | 'grey' | 'blue' }) {
  const t = {
    green: 'bg-grab-light text-grab-dark',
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
    <span className="inline-flex items-center gap-2 text-sm font-semibold">
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-paper"><span className={cx('block h-full rounded-full', c)} style={{ width: `${pct}%` }} /></span>
      {pct}%
    </span>
  );
}

/**
 * Real vehicle photos in public/vehicles, by model name. Add a file there and list it here;
 * models without a photo fall back to the drawing.
 */
export const VEHICLE_PHOTOS: Record<string, string> = {
  // 'ONiON T1': '/vehicles/onion-t1.jpg',
};

/** A vehicle shown like a listing photo: the real photo when we have one, otherwise the side-view drawing. */
export function VehiclePhoto({ type, model, label, ev = true, className, size = 150 }: { type: '2W' | '3W' | '4W'; model?: string; label?: string; ev?: boolean; className?: string; size?: number }) {
  const photo = model ? VEHICLE_PHOTOS[model] : undefined;
  return (
    <figure className={cx('relative grid place-items-center overflow-hidden rounded-xl bg-gradient-to-b from-[#f4f7f5] to-[#e7eee9]', className ?? 'h-28 w-full')}>
      {photo
        ? <img src={photo} alt={model} className="absolute inset-0 h-full w-full object-cover" />
        : <Vehicle type={type} color={ev ? '#00b14f' : '#8a8f98'} size={size} />}
      {label && <figcaption className="absolute bottom-1.5 left-2 rounded-md bg-white/90 px-1.5 text-[11px] font-semibold text-ink">{label}</figcaption>}
    </figure>
  );
}

/** Side-view drawings of an electric scooter (2W), tuk-tuk (3W) and car (4W) in a white body with an accent band
 * (Grab green for EVs, grey for the old petrol vehicle). No people, no logos. */
export function Vehicle({ type, color = '#00b14f', size = 64 }: { type: '2W' | '3W' | '4W'; color?: string; size?: number }) {
  const h = Math.round(size * 0.6);
  const tyre = '#1f2421';
  const glass = '#cfe3ee';
  const body = '#f7f9f8';
  const edge = '#c9d2cd';
  const dark = '#2b312d';
  const Wheel = ({ x, y, r }: { x: number; y: number; r: number }) => (
    <g>
      <circle cx={x} cy={y} r={r} fill={tyre} />
      <circle cx={x} cy={y} r={r * 0.62} fill="#aeb8b2" />
      <circle cx={x} cy={y} r={r * 0.5} fill="#d9e0dc" />
      {[0, 72, 144, 216, 288].map((a) => (
        <line key={a} x1={x} y1={y} x2={x + Math.cos((a * Math.PI) / 180) * r * 0.5} y2={y + Math.sin((a * Math.PI) / 180) * r * 0.5} stroke="#8c968f" strokeWidth={r * 0.14} />
      ))}
      <circle cx={x} cy={y} r={r * 0.16} fill="#5d665f" />
    </g>
  );
  const shade = <ellipse cx="60" cy="69" rx="54" ry="2.6" fill="#000" opacity=".12" />;
  if (type === '2W')
    return (
      <svg viewBox="0 0 120 72" width={size} height={h} aria-hidden="true">
        {shade}
        <path d="M84 30 L97 58" stroke="#5d665f" strokeWidth="3.2" strokeLinecap="round" />
        <Wheel x={26} y={56} r={12} />
        <Wheel x={97} y={56} r={12} />
        <path d="M84 50 Q97 38 110 50" stroke={body} strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M84 50 Q97 38 110 50" stroke={edge} strokeWidth=".8" fill="none" />
        <path d="M10 44 Q10 33 24 31 L58 29 Q67 29 69 37 L71 45 Q62 51 44 51 L22 51 Q10 51 10 44 Z" fill={body} stroke={edge} strokeWidth=".8" />
        <path d="M12 43 Q30 40 68 40 L69.5 44 Q40 46 13 47 Z" fill={color} />
        <path d="M44 51 H78 V47 H48 Z" fill={dark} />
        <path d="M70 50 L80 22 Q82 15 89 15 L92 15 L86 40 Q83 49 76 51 Z" fill={body} stroke={edge} strokeWidth=".8" />
        <path d="M76 46 L83 24" stroke={color} strokeWidth="2.4" />
        <path d="M23 29 Q23 23 31 23 L55 23 Q62 23 62 28 L62 30 L23 30 Z" fill={dark} />
        <path d="M86 15 L95 10" stroke={dark} strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="91" cy="21" rx="2.6" ry="3.4" fill="#fff6c8" stroke={dark} strokeWidth=".8" />
        <rect x="8.5" y="38" width="3.5" height="4" rx="1" fill="#e4572e" />
      </svg>
    );
  if (type === '3W')
    return (
      <svg viewBox="0 0 120 72" width={size} height={h} aria-hidden="true">
        {shade}
        {/* canopy */}
        <path d="M12 17 Q12 7 22 7 L80 7 Q90 7 93 15 L94 18 L12 18 Z" fill={color} />
        <path d="M12 17 H94" stroke="#000" strokeOpacity=".2" strokeWidth="1.4" />
        {/* open passenger side with bench seat */}
        <path d="M12 18 L16 18 L16 40 L11 40 Z" fill={dark} />
        <path d="M16 18 H60 V40 H16 Z" fill="#e9efeb" />
        <path d="M22 26 Q22 23 25 23 L47 23 Q50 23 50 26 L50 36 L22 36 Z" fill={dark} />
        <path d="M20 36 H56 V40 H20 Z" fill="#3b4540" />
        {/* open driver area, windscreen and handlebar */}
        <path d="M60 18 L64 18 L64 42 L60 42 Z" fill={dark} />
        <path d="M64 18 H86 L92 38 H64 Z" fill="#e9efeb" />
        <path d="M86 18 L93 18 L99 38 L92 38 Z" fill={glass} stroke={dark} strokeWidth="1.2" />
        <path d="M88.5 21 L90.5 21 L95 34 L93 34 Z" fill="#fff" opacity=".6" />
        <path d="M70 34 L72 30" stroke={dark} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M78 33 L89 30" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
        {/* rear tub */}
        <path d="M8 55 Q6 44 9 40 L62 40 L64 56 L10 57 Q8 57 8 55 Z" fill={body} stroke={edge} strokeWidth=".8" />
        <path d="M7.4 45 H62.6 L63.2 50 H7.6 Z" fill={color} />
        <path d="M62 52 H84 V56 H62 Z" fill={dark} />
        {/* front cowl over the single front wheel */}
        <path d="M84 56 L86 46 Q88 38 96 37.5 L100 37.5 Q107 39 108 47 L108 51 Q100 49 96 56 Z" fill={body} stroke={edge} strokeWidth=".8" />
        <path d="M86 46 Q90 42 97 41.5 L107 43" stroke={color} strokeWidth="3" fill="none" />
        <ellipse cx="105" cy="40.5" rx="2.4" ry="2.6" fill="#fff6c8" stroke={dark} strokeWidth=".8" />
        <path d="M101 48 L99 60" stroke="#5d665f" strokeWidth="2.4" />
        <path d="M90 58 Q99 49 108 58" fill="none" stroke={dark} strokeWidth="2.2" />
        <path d="M20 57 Q32 45 44 57 Z" fill={dark} />
        <Wheel x={32} y={59} r={10} />
        <Wheel x={99} y={61} r={7.5} />
        <rect x="6.5" y="42" width="3" height="5" rx="1" fill="#e4572e" />
      </svg>
    );
  return (
    <svg viewBox="0 0 120 72" width={size} height={h} aria-hidden="true">
      {shade}
      <path d="M5 50 Q5 41 13 39 L30 35 L44 21 Q49 16 57 16 L80 16 Q88 16 94 22 L104 34 Q114 36 116 44 L116 51 Q116 56 111 56 L9 56 Q5 56 5 50 Z" fill={body} stroke={edge} strokeWidth=".8" />
      <path d="M47 23 Q50 20 55 20 L66 20 L66 34 L35 34 Z" fill={glass} />
      <path d="M70 20 L80 20 Q86 20 90 24 L98 34 L70 34 Z" fill={glass} />
      <rect x="66" y="19" width="4" height="16" fill={dark} />
      <path d="M6 44 Q40 41 116 43 L116 47 Q40 45 6 48 Z" fill={color} />
      <path d="M68 36 V54" stroke="#000" strokeOpacity=".18" strokeWidth="1" />
      <rect x="57" y="38" width="7" height="1.8" rx=".9" fill={dark} opacity=".6" />
      <rect x="74" y="38" width="7" height="1.8" rx=".9" fill={dark} opacity=".6" />
      <path d="M18 56 Q30 42 42 56 Z M82 56 Q94 42 106 56 Z" fill={dark} />
      <Wheel x={30} y={57} r={10} />
      <Wheel x={94} y={57} r={10} />
      <path d="M108 39 L115 41 L115 43.5 L109 43 Z" fill="#fff6c8" stroke={dark} strokeWidth=".6" />
      <path d="M5 42 L9 41.5 L9 44.5 L5 45 Z" fill="#e4572e" />
    </svg>
  );
}

export function Coin({ size = 22 }: { size?: number }) {
  return <span aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.5 }} className="grid shrink-0 place-items-center rounded-full bg-[#f5b400] font-black text-white ring-2 ring-[#ffd966]">G</span>;
}
