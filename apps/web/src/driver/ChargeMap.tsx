import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { VType } from '../api';
import { formatDay } from '../dates';
import { useLang, useT } from '../i18n';
import { cx, ErrorNote } from '../ui';

type Row = [name: string, name_km: string, lat: number, lng: number, plugs: string[], hours: string];
interface Stations { source: string; url: string; date: string; stations: Row[] }
type Spot = [lat: number, lng: number];

const PHNOM_PENH: Spot = [11.5564, 104.9282];
const SHOWN = 8;

/** Kilometres in a straight line. */
function km(a: Spot, b: Spot) {
  const r = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Public charging stations near the driver. The phone works out what is near: the location is never sent to our API. */
export default function ChargeMap({ type }: { type: VType }) {
  const t = useT();
  const { lang } = useLang();
  const [data, setData] = useState<Stations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Spot | null>(null);
  const [asking, setAsking] = useState(false);
  const [middle, setMiddle] = useState<Spot>(PHNOM_PENH);
  const [picked, setPicked] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const dots = useRef<L.CircleMarker[]>([]);
  const list = useRef<HTMLUListElement>(null);

  function load() {
    setError(null);
    fetch('/stations.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(setData, () => setError('The list of stations did not load.'));
  }
  useEffect(load, []);

  useEffect(() => {
    // A canvas lets a finger miss a dot by a few pixels.
    const m = L.map(box.current!, { zoomControl: false, renderer: L.canvas({ tolerance: 12 }) }).setView(PHNOM_PENH, 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(m);
    m.attributionControl.setPrefix(false);
    m.on('moveend', () => { const c = m.getCenter(); setMiddle([c.lat, c.lng]); });
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!data || !map.current) return;
    dots.current = data.stations.map((s, i) => L.circleMarker([s[2], s[3]], { radius: 8, color: '#fff', weight: 2, fillColor: '#00803a', fillOpacity: 1 }).addTo(map.current!).on('click', () => { setPicked(i); list.current?.scrollTo({ top: 0 }); }));
    return () => dots.current.forEach((x) => x.remove());
  }, [data]);

  useEffect(() => {
    dots.current.forEach((x, i) => x.setStyle({ fillColor: i === picked ? '#e8590c' : '#00803a' }).setRadius(i === picked ? 12 : 8));
    if (picked !== null) dots.current[picked]?.bringToFront();
  }, [picked, data]);

  useEffect(() => {
    if (!me || !map.current) return;
    const dot = L.circleMarker(me, { radius: 9, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }).addTo(map.current);
    return () => { dot.remove(); };
  }, [me]);

  // Nearest first: to the driver, or to the middle of the map until we know where they are.
  const near = useMemo(() => {
    const from = me ?? middle;
    const all = (data?.stations ?? []).map((s, i) => ({ s, i, away: km(from, [s[2], s[3]]) })).sort((a, b) => a.away - b.away);
    const first = all.filter((x) => x.i === picked);
    return [...first, ...all.filter((x) => x.i !== picked)].slice(0, SHOWN);
  }, [data, me, middle, picked]);

  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError('This phone cannot share its location. Move the map to your area instead.');
    setAsking(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here: Spot = [coords.latitude, coords.longitude];
        setAsking(false);
        setMe(here);
        setPicked(null);
        // Show the driver together with the three nearest stations.
        const nearest = (data?.stations ?? []).map((s): Spot => [s[2], s[3]]).sort((a, b) => km(here, a) - km(here, b)).slice(0, 3);
        map.current?.fitBounds(L.latLngBounds([here, ...nearest]), { paddingTopLeft: [36, 36], paddingBottomRight: [36, 90], maxZoom: 15 });
      },
      (e) => { setAsking(false); setError(e.code === e.PERMISSION_DENIED ? 'Location is off. Allow it for this site, or move the map to your area.' : 'We could not find your location. Move the map to your area instead.'); },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative h-[42%] min-h-56 shrink-0">
        <div ref={box} className="isolate h-full w-full bg-paper" role="application" aria-label={t('Charging map')} />
        <button onClick={locate} disabled={asking || !data} className="absolute bottom-7 left-1/2 min-h-11 -translate-x-1/2 rounded-full bg-brand-dark px-5 text-sm font-semibold whitespace-nowrap text-white shadow-lg disabled:opacity-70">{t(asking ? 'Finding you…' : me ? 'Update my location' : 'Use my location')}</button>
      </div>
      <ul ref={list} className="flex-1 divide-y divide-line overflow-y-auto px-5 pb-6">
        {(error || type !== '4W') && (
          <li className="space-y-2 py-3">
            {error && <ErrorNote error={t(error)} />}
            {error && !data && <button onClick={load} className="min-h-11 font-semibold text-brand-dark underline">{t('Try again')}</button>}
            {type !== '4W' && <p className="rounded-xl bg-[#ffead9] p-3 text-sm text-[#9a4a00]">{t('These stations list plugs for cars. Ask the station or your dealer if your EV can charge there before you go.')}</p>}
          </li>
        )}
        {data && <li className="py-3 text-sm font-semibold">{t(me ? 'Nearest to you' : 'Nearest to the middle of the map')}</li>}
        {near.map(({ s, i, away }) => (
          <li key={i} className={cx('flex items-center gap-3 py-3', i === picked && 'font-semibold')}>
            <button onClick={() => { setPicked(i); map.current?.setView([s[2], s[3]], 16); list.current?.scrollTo({ top: 0 }); }} className="min-h-11 min-w-0 flex-1 text-left">
              <span className="block">{(lang === 'km' && s[1]) || s[0]}</span>
              <span className="block text-sm font-normal text-mut">
                {[me && t('about {n} km', { n: away < 10 ? away.toFixed(1) : Math.round(away) }), s[5] === '24/7' ? t('Open 24 hours') : s[5], s[4].join(', ') || t('Plug not known')].filter(Boolean).join(' · ')}
              </span>
            </button>
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${s[2]},${s[3]}`} target="_blank" rel="noreferrer" className="grid min-h-11 shrink-0 place-items-center rounded-xl border border-brand-dark px-3 text-sm font-semibold text-brand-dark">{t('Directions')}</a>
          </li>
        ))}
        {data && (
          <li className="space-y-1 py-3 text-xs text-mut">
            <p>{t('{n} stations in the official list of {day}. Newer ones may be missing, so also look in the UnifyCharge app.', { n: data.stations.length, day: formatDay(data.date, lang === 'km') })}</p>
            <p>{t('Distances are in a straight line. EV360 does not receive or keep your location.')}</p>
            <p>{t('Where this comes from')}: <a href={data.url} target="_blank" rel="noreferrer" className="underline">{data.source}</a> (CC BY-SA)</p>
          </li>
        )}
      </ul>
    </div>
  );
}
