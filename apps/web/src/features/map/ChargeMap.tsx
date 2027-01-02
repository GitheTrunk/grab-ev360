import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { day, type VType } from '@/api';
import { useLang, useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { cn } from '@/lib/utils';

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
  const [noStreets, setNoStreets] = useState(false);
  const [asking, setAsking] = useState(false);
  const [middle, setMiddle] = useState<Spot>(PHNOM_PENH);
  const [picked, setPicked] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const dots = useRef<L.CircleMarker[]>([]);

  function load() {
    setError(null);
    fetch('/stations.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then(setData, () => setError('The list of stations did not load.'));
  }
  useEffect(load, []);

  useEffect(() => {
    // A canvas lets a finger miss a dot by a few pixels.
    const m = L.map(box.current!, { zoomControl: false, renderer: L.canvas({ tolerance: 12 }) }).setView(PHNOM_PENH, 12);
    // OpenStreetMap refuses a page that does not say which website it is. It gets the address of the site, never the page or the driver.
    const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(m);
    // Without streets the map is only grey, so the driver is told why.
    streets.on('tileerror', () => setNoStreets(true)).on('tileload', () => setNoStreets(false));
    m.attributionControl.setPrefix(false);
    m.on('moveend', () => { const c = m.getCenter(); setMiddle([c.lat, c.lng]); });
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!data || !map.current) return;
    dots.current = data.stations.map((s, i) => L.circleMarker([s[2], s[3]], { radius: 8, color: '#fff', weight: 2, fillColor: '#00803a', fillOpacity: 1 }).addTo(map.current!).on('click', () => { setPicked(i); box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }));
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
    <>
      <div className="relative -mx-5 -mt-3 h-[42dvh] min-h-56 shrink-0">
        <div ref={box} className="isolate h-full w-full bg-bubble" role="application" aria-label={t('Charging map')} />
        <Button onClick={locate} disabled={asking || !data} className="absolute bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap shadow-lg">{t(asking ? 'Finding you…' : me ? 'Update my location' : 'Use my location')}</Button>
      </div>
      {noStreets && <Notice tone="warning">{t('The street map did not load. Check your internet. The list below still works.')}</Notice>}
      {error && <Notice tone="error">{t(error)}</Notice>}
      {error && !data && <Button variant="secondary" block onClick={load}>{t('Try again')}</Button>}
      {type !== '4W' && <Notice tone="warning">{t('These stations list plugs for cars. Ask the station or your dealer if your EV can charge there before you go.')}</Notice>}
      {data && <h2 className="type-h3">{t(me ? 'Nearest to you' : 'Nearest to the middle of the map')}</h2>}
      {data && (
        <Card className="gap-0 divide-y divide-border px-4 py-1">
          {near.map(({ s, i, away }) => (
            <div key={i} data-slot="station" className="flex items-center gap-3 py-3">
              <button type="button" onClick={() => { setPicked(i); map.current?.setView([s[2], s[3]], 16); box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} className="min-h-11 min-w-0 flex-1 text-left">
                <span className={cn('block', i === picked ? 'type-body-strong text-primary-text' : 'type-body-strong')}>{(lang === 'km' && s[1]) || s[0]}</span>
                <span className="block type-caption text-text-2">
                  {[me && t('about {n} km', { n: away < 10 ? away.toFixed(1) : Math.round(away) }), s[5] === '24/7' ? t('Open 24 hours') : s[5], s[4].join(', ') || t('Plug not known')].filter(Boolean).join(' · ')}
                </span>
              </button>
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${s[2]},${s[3]}`} target="_blank" rel="noreferrer" className="grid min-h-11 shrink-0 place-items-center rounded-button border border-border px-3 type-body-strong text-primary-text">{t('Directions')}</a>
            </div>
          ))}
        </Card>
      )}
      {data && (
        <div className="flex flex-col gap-1 type-caption text-text-2">
          <p>{t('{n} stations in the official list of {day}. Newer ones may be missing, so also look in the UnifyCharge app.', { n: data.stations.length, day: day(data.date) })}</p>
          <p>{t('Distances are in a straight line. EV360 does not receive or keep your location.')}</p>
          <p>{t('Where this comes from')}: <a href={data.url} target="_blank" rel="noreferrer" className="underline">{data.source}</a> (CC BY-SA)</p>
        </div>
      )}
    </>
  );
}
