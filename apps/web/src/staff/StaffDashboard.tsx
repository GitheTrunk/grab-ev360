import { api, dateTime, type Stage } from '../api';
import { useLive } from '../hooks';
import { useT } from '../i18n';
import { Card, ErrorNote, Tag } from '../ui';

const STAGE: Record<Stage, [string, 'grey' | 'sun' | 'blue' | 'green']> = {
  new: ['New', 'grey'],
  requested: ['Waiting for a choice', 'sun'],
  accepted: ['Offer accepted', 'blue'],
  handover: ['Handover proposed', 'green'],
};

export default function StaffDashboard() {
  const t = useT();
  const live = useLive(() => api.staff());
  const v = live.data;
  if (!v) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;
  const totals: [string, number][] = [
    ['Requests', v.totals.requests],
    ['Without an offer', v.totals.waiting],
    ['Offers accepted', v.totals.accepted],
    ['Handovers proposed', v.totals.handovers],
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('Staff')}</h1>
      <ErrorNote error={live.error && t(live.error)} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map(([label, n]) => <Card key={label}><div className="text-3xl font-bold">{n}</div><div className="text-sm text-mut">{t(label)}</div></Card>)}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-mut"><tr>{['Driver', 'Vehicle', 'Offers', 'Dealer', 'Status', 'Asked on'].map((h) => <th key={h} className="whitespace-nowrap py-1 pr-4 font-semibold">{t(h)}</th>)}</tr></thead>
          <tbody>
            {v.requests.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="py-2 pr-4 font-semibold">{r.driver}</td>
                <td className="pr-4">{r.type} · {r.year} {r.vehicle}</td>
                <td className="pr-4">{r.offers}</td>
                <td className="pr-4">{r.dealer ?? '–'}</td>
                <td className="pr-4"><Tag tone={STAGE[r.stage][1]}>{t(STAGE[r.stage][0])}</Tag></td>
                <td className="whitespace-nowrap">{dateTime(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {v.requests.length === 0 && <p className="py-3 text-center text-mut">{t('No requests yet.')}</p>}
      </Card>
      <Card>
        <b>{t('Activity')}</b>
        {v.events.length === 0 && <p className="text-sm text-mut">{t('Nothing yet.')}</p>}
        {v.events.map((e) => <div key={e.id} className="mt-2 flex justify-between gap-3 text-sm"><span>{e.text}</span><span className="shrink-0 text-mut">{dateTime(e.created_at)}</span></div>)}
      </Card>
    </div>
  );
}
