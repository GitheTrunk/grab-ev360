import { cx } from '../ui';

// A stylised Phnom Penh street map for the demo: real road and area names, the river on the east,
// parks, building blocks, the driver's live location and tappable pins. Drawn in SVG, so it works offline.

export interface MapPin {
  id: string;
  x: number; // 0 to 100, left to right
  y: number; // 0 to 100, top to bottom
  kind: 'charge' | 'swap' | 'service';
  n: number;
  label: string;
  selected?: boolean;
  dim?: boolean;
}

const W = 338;
const H = 208;

const ICON: Record<MapPin['kind'], string> = {
  charge: 'M13 2 4 14h6l-1 8 9-12h-6l1-8z',
  swap: 'M7 4h10a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V6a2 2 0 012-2zm3-2h4v2h-4zM8 13h8v5H8z',
  service: 'M21 7.5a5 5 0 01-6.6 4.7L7 19.6a2 2 0 11-2.8-2.8l7.4-7.4A5 5 0 0118 3l-3 3 .5 2.5L18 9l3-3a5 5 0 010 1.5z',
};
const COLOR: Record<MapPin['kind'], string> = { charge: '#00b14f', swap: '#2a6fdb', service: '#1e1e1e' };

export function CityMap({ pins, onPick, label }: { pins: MapPin[]; onPick: (id: string) => void; label: string }) {
  return (
    <div className="relative h-52 overflow-hidden rounded-xl border border-line bg-[#eef0ec]" role="img" aria-label={label}>
      <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {/* building blocks */}
        <g fill="#e3e6e1">
          {Array.from({ length: 9 }).flatMap((_, r) =>
            Array.from({ length: 12 }).map((__, c) => {
              const x = c * 21 + (r % 2 ? 6 : 2);
              const y = r * 24 + 4;
              return x < 228 ? <rect key={`${r}-${c}`} x={x} y={y} width={15} height={17} rx={2} /> : null;
            }),
          )}
          <rect x="272" y="10" width="20" height="16" rx="2" /><rect x="298" y="14" width="26" height="14" rx="2" />
          <rect x="280" y="100" width="22" height="18" rx="2" /><rect x="306" y="96" width="24" height="20" rx="2" />
          <rect x="274" y="168" width="26" height="16" rx="2" /><rect x="306" y="176" width="22" height="18" rx="2" />
        </g>
        {/* parks */}
        <g fill="#d3ebcf">
          <rect x="188" y="44" width="30" height="20" rx="4" />
          <rect x="120" y="110" width="34" height="26" rx="5" />
          <rect x="196" y="150" width="22" height="30" rx="4" />
          <rect x="30" y="150" width="40" height="22" rx="5" />
        </g>
        {/* river */}
        <path d="M246 -5 C238 40 252 70 244 104 C236 140 252 170 248 215" stroke="#b7d5ef" strokeWidth="30" fill="none" />
        <path d="M262 215 C270 190 290 182 345 176" stroke="#b7d5ef" strokeWidth="18" fill="none" />
        {/* road casings, then roads */}
        <g fill="none" strokeLinecap="round" stroke="#d6d9d3">
          <path d="M-5 96 L232 68" strokeWidth="9" />
          <path d="M176 -5 L182 215" strokeWidth="9" />
          <path d="M208 -5 L214 215" strokeWidth="8" />
          <path d="M-5 140 L232 140 M232 150 L345 140" strokeWidth="8" />
          <path d="M60 -5 C70 60 90 120 150 215" strokeWidth="8" />
        </g>
        <g fill="none" strokeLinecap="round" stroke="#ffffff">
          <path d="M-5 96 L232 68" strokeWidth="6.5" />
          <path d="M176 -5 L182 215" strokeWidth="6.5" />
          <path d="M208 -5 L214 215" strokeWidth="5.5" />
          <path d="M-5 140 L232 140 M232 150 L345 140" strokeWidth="5.5" />
          <path d="M60 -5 C70 60 90 120 150 215" strokeWidth="5.5" />
          <path d="M0 30 L230 24 M0 186 L230 190 M110 -5 L118 215 M140 -5 L146 215 M20 -5 L26 215 M300 -5 L306 215 M262 60 L345 66" strokeWidth="2.6" />
        </g>
        {/* road and place names */}
        <g fill="#8a948e" fontSize="6.5" fontFamily="Inter, system-ui, sans-serif" fontWeight="600">
          <text x="18" y="91" transform="rotate(-6.7 18 91)">Russian Blvd</text>
          <text x="172" y="190" transform="rotate(-88 172 190)">Monivong Blvd</text>
          <text x="204" y="128" transform="rotate(-88 204 128)">Norodom Blvd</text>
          <text x="40" y="136">Sihanouk Blvd</text>
          <text x="92" y="168" transform="rotate(58 92 168)">Mao Tse Toung</text>
        </g>
        <g fill="#a3aca6" fontSize="7" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" letterSpacing="0.6">
          <text x="84" y="14">SEN SOK</text>
          <text x="30" y="70">TOUL KORK</text>
          <text x="186" y="40">DAUN PENH</text>
          <text x="126" y="158">BKK1</text>
          <text x="186" y="206">CHAMKAR MON</text>
          <text x="276" y="118">CHBAR AMPOV</text>
        </g>
        <text x="254" y="56" fill="#7fa9cf" fontSize="7" fontStyle="italic" fontFamily="Inter, system-ui, sans-serif" transform="rotate(-80 254 56)">Tonle Sap</text>
        <g fill="#5f8f58" fontSize="5.5" fontFamily="Inter, system-ui, sans-serif">
          <text x="190" y="57">Wat Phnom</text>
          <text x="121" y="125">Olympic Stadium</text>
        </g>
      </svg>

      {/* driver location with heading */}
      <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" title="You">
        <span className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-[#2a6fdb]/15" />
        <span className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2a6fdb]/15" />
        <svg className="absolute left-1/2 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 16 16"><path d="M0 4 L16 8 L0 12 Z" fill="#2a6fdb" opacity=".55" /></svg>
        <span className="relative block h-4 w-4 rounded-full border-[3px] border-white bg-[#2a6fdb] shadow" />
      </span>

      {pins.map((p) => (
        <button
          key={p.id}
          onClick={() => onPick(p.id)}
          style={{ left: `${p.x}%`, top: `${p.y}%`, background: p.dim ? '#9aa39e' : COLOR[p.kind] }}
          aria-label={p.label}
          className={cx('absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-white shadow-md transition', p.selected && 'z-10 scale-125 ring-2 ring-ink')}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={ICON[p.kind]} /></svg>
          <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-sun px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">{p.n}</span>
        </button>
      ))}

      <span className="pointer-events-none absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-white text-mut shadow" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
      </span>
    </div>
  );
}
