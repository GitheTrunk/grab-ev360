import { useEffect, useRef, useState } from 'react';
import { useLang, useT } from '../i18n';
import { cx } from '../ui';

/** Short screen recordings of this prototype, with English and Khmer captions (public/guides). */
export const GUIDES = [
  { id: 'trial', title: 'Start a free trial', secs: 16 },
  { id: 'pay', title: 'How daily payment works', secs: 18 },
  { id: 'charge', title: 'Charge and pay with KHQR', secs: 15 },
  { id: 'service', title: 'Book a service, get help', secs: 25 },
];

type Cue = { start: number; end: number; text: string };
const toSec = (ts: string) => ts.split(':').reduce((a, p) => a * 60 + Number(p), 0);
function parseVtt(src: string): Cue[] {
  return src.split(/\n\n+/).flatMap((block) => {
    const lines = block.trim().split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) return [];
    const [a, b] = lines[i].split('-->').map((x) => toSec(x.trim()));
    return [{ start: a, end: b, text: lines.slice(i + 1).join(' ') }];
  });
}

function Player({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const ref = useRef<HTMLVideoElement>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    // Captions are drawn by the app (not the browser) so Khmer uses the app's Khmer font.
    let live = true;
    fetch(`/guides/${id}-${lang}.vtt`).then((r) => r.text()).then((s) => live && setCues(parseVtt(s))).catch(() => setCues([]));
    return () => { live = false; };
  }, [id, lang]);
  const cue = cues.find((c) => now >= c.start && now < c.end);
  return (
    <div className="pop absolute inset-0 z-10 flex flex-col rounded-[34px] bg-ink" role="dialog" aria-label={title}>
      <div className="flex items-center gap-2 px-4 pb-2 pt-10 text-white">
        <b className="flex-1">{title}</b>
        <button onClick={onClose} aria-label={t('Close')} className="grid h-9 w-9 place-items-center rounded-full bg-white/15">✕</button>
      </div>
      <video
        key={`${id}-${lang}`}
        ref={ref}
        className="min-h-0 flex-1 bg-black object-contain"
        src={`/guides/${id}-${lang}.mp4`}
        poster={`/guides/${id}-${lang}.jpg`}
        autoPlay
        controls
        playsInline
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
      />
      <div aria-live="polite" className="flex min-h-16 items-center justify-center px-4 pt-3 text-center text-[15px] font-semibold leading-snug text-white">
        {cue?.text ?? ''}
      </div>
      <p className="px-4 py-3 text-center text-xs text-white/70">{t('Captions follow your language setting.')}</p>
    </div>
  );
}

export default function Guides() {
  const t = useT();
  const { lang } = useLang();
  const [open, setOpen] = useState<string | null>(null);
  const g = GUIDES.find((x) => x.id === open);
  return (
    <div className="space-y-2">
      {g && <Player id={g.id} title={t(g.title)} onClose={() => setOpen(null)} />}
      <div className="px-1">
        <h3 className="text-sm font-bold">{t('Video guides')}</h3>
        <p className="text-xs text-mut">{t('Watch how to use EV360, step by step.')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {GUIDES.map((x) => (
          <button key={x.id} onClick={() => setOpen(x.id)} className="group overflow-hidden rounded-2xl border border-line bg-white text-left">
            <div className="relative h-28 overflow-hidden bg-paper">
              <img src={`/guides/${x.id}-${lang}.jpg`} alt="" loading="lazy" className="w-full object-cover object-top" />
              <span className="absolute inset-0 grid place-items-center bg-black/15">
                <span className={cx('grid h-10 w-10 place-items-center rounded-full bg-white/95 text-grab shadow transition group-hover:scale-110')}>▶</span>
              </span>
              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 text-[11px] font-semibold text-white">0:{String(x.secs).padStart(2, '0')}</span>
            </div>
            <div className="px-2.5 py-2 text-sm font-semibold leading-tight">{t(x.title)}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
