import { useState } from 'react';
import { api, money, type BookingStatus } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Row, Tag } from '../ui';
import type { ScreenProps } from './screens';

export const STATUS_TONE: Record<BookingStatus, 'sun' | 'blue' | 'green' | 'grey' | 'red'> = {
  requested: 'sun',
  confirmed: 'blue',
  in_progress: 'blue',
  done: 'green',
  cancelled: 'grey',
};
export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Waiting for center',
  confirmed: 'Confirmed',
  in_progress: 'In the workshop',
  done: 'Done',
  cancelled: 'Cancelled',
};
const SLOTS = ['Today 15:00', 'Tomorrow 8:00', 'Tomorrow 14:00'];

export default function Service({ v, catalog, busy, go, act }: ScreenProps) {
  const t = useT();
  const centers = catalog.service_centers.filter((c) => c.types.includes(v.driver.type));
  const [sel, setSel] = useState(centers[0]?.id);
  const [service, setService] = useState('general');
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const center = centers.find((c) => c.id === sel);
  const care = v.driver.plan_id === 'care';
  const menu = catalog.service_menu.filter((m) => center?.services.includes(m.id));
  const active = v.bookings.filter((b) => !['done', 'cancelled'].includes(b.status));
  const past = v.bookings.filter((b) => ['done', 'cancelled'].includes(b.status));

  const priceOf = (sid: string) => {
    const base = catalog.service_menu.find((m) => m.id === sid)?.price[v.driver.type] ?? 0;
    return care ? base * (1 - catalog.care_discount) : base;
  };

  return (
    <>
      {active.map((b) => (
        <Card key={b.id} className="border-grab">
          <div className="flex items-center justify-between gap-2"><b>{t(b.service_name)}</b><Tag tone={STATUS_TONE[b.status]}>{t(STATUS_LABEL[b.status])}</Tag></div>
          <div className="text-sm text-mut">{b.center} · {t(b.slot)}</div>
          {b.note && <div className="mt-1 text-sm">“{b.note}”</div>}
          <Row label={t('Price')} value={b.price ? money(b.price, true) : t('Free')} />
          {['requested', 'confirmed'].includes(b.status) && (
            <Button variant="danger" className="mt-2" disabled={busy} onClick={() => act(() => api.cancelService(b.id), undefined, t('Booking cancelled'))}>{t('Cancel booking')}</Button>
          )}
        </Card>
      ))}

      {!v.can_book_service && (
        <Card tone="soft" className="space-y-2 text-center">
          <p className="text-grab-dark">{t('Booking opens once you have an EV. Start with the free trial.')}</p>
          <Button onClick={() => go('savings')}>{t('See my savings')}</Button>
        </Card>
      )}

      <div className="relative h-40 overflow-hidden rounded-xl border border-line bg-[#eef3ef]" role="img" aria-label={t('Map of service centers')}>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 48 Q30 40 50 52 T100 46" stroke="#cfe0f5" strokeWidth="7" fill="none" />
          <path d="M20 0 L35 100 M0 20 L100 30 M60 0 L70 100 M0 78 L100 70" stroke="#fff" strokeWidth="2.2" fill="none" />
        </svg>
        {centers.map((c, i) => (
          <button key={c.id} onClick={() => setSel(c.id)} style={{ left: `${c.x}%`, top: `${c.y}%` }} aria-label={c.name}
            className={cx('absolute grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-ink text-xs font-bold text-white shadow', sel === c.id && 'scale-125 bg-grab ring-2 ring-ink')}>{i + 1}</button>
        ))}
      </div>

      <div className="space-y-1.5">
        {centers.map((c, i) => (
          <button key={c.id} onClick={() => setSel(c.id)} className={cx('w-full rounded-xl border px-3 py-2 text-left text-sm', sel === c.id ? 'border-grab bg-grab-light/50' : 'border-line')}>
            <span className="flex items-center justify-between gap-2"><b>{i + 1}. {c.name}</b><span className="text-xs text-mut">{t('Rating {r}', { r: c.rating })}</span></span>
            <span className="text-mut">{c.area} · {c.hours}</span>
          </button>
        ))}
      </div>

      {center && v.can_book_service && (
        <Card className="space-y-3">
          <b>{t('Book at {name}', { name: center.name })}</b>
          <div className="space-y-1.5">
            {menu.map((m) => (
              <label key={m.id} className={cx('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm', service === m.id ? 'border-grab bg-grab-light/50' : 'border-line')}>
                <input type="radio" name="svc" className="accent-[#00b14f]" checked={service === m.id} onChange={() => setService(m.id)} />
                <span className="flex-1">{t(m.name)}<small className="block text-mut">{t('about {n} min', { n: m.minutes })}</small></span>
                <b>{priceOf(m.id) ? money(priceOf(m.id), true) : t('Free')}</b>
              </label>
            ))}
          </div>
          {care && <div className="text-xs text-grab-dark">{t('EV360 Care: 10% off at partner centers')}</div>}
          <div className="text-xs font-semibold text-sun-dark">{t('+{n} GrabCoins when the dealer finishes your check-up', { n: v.coins.rules.checkup })}</div>
          <div className="grid grid-cols-3 gap-2">
            {SLOTS.map((s) => (
              <button key={s} onClick={() => setSlot(s)} className={cx('rounded-xl border py-2 text-xs font-semibold', slot === s ? 'border-grab bg-grab-light text-grab-dark' : 'border-line')}>{t(s)}</button>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={t('What’s wrong? (optional)')}
            className="w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-grab" />
          <Button disabled={!slot || busy || !menu.some((m) => m.id === service)}
            onClick={() => act(() => api.bookService({ centerId: center.id, service, slot, note }), undefined, t('Booked. The center will confirm.')).then(() => { setSlot(''); setNote(''); })}>
            {t('Book service')}
          </Button>
        </Card>
      )}

      {past.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-sm font-semibold text-mut">{t('Service history')}</div>
          {past.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-sm">
              <span>{t(b.service_name)}<small className="block text-mut">{b.center} · {t(b.slot)}</small></span>
              <Tag tone={STATUS_TONE[b.status]}>{t(STATUS_LABEL[b.status])}</Tag>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
