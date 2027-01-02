import { useState } from 'react';
import { recordDate, type AdminView } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';

type Activity = AdminView['events'][number];

// An event is one English sentence, written by the API and never changed. This finds the short name for it, in the language of the page.
const NAMES: Record<Activity['actor'], [RegExp, string][]> = {
  admin: [
    [/^New password made for /, 'Dealer password changed'], [/^Repayment plan approved/, 'Repayment plan approved'], [/^Repayment plan sent back/, 'Repayment plan sent back'],
    [/^Energy prices changed/, 'Energy prices changed'], [/^Repayment product /, 'Repayment products'], [/ in stock at /, 'Vehicle listing updated'], [/ assigned /, 'Dealer account added'], [/ updated /, 'User access changed'], [/./, 'Dealer access changed'],
  ],
  driver: [
    [/ asked for offers on /, 'Offers requested'], [/ sent a trade-in /, 'Trade-in sent'], [/ took back the request$/, 'Taken back by the driver'], [/ accepted the offer from /, 'Offer accepted'], [/ proposed a handover time$/, 'Handover proposed'],
    [/ made the first payment/, 'First payment made'], [/ booked the EV pickup$/, 'Pickup booked'], [/ received the EV$/, 'The driver has the EV'], [/ reported a problem /, 'The driver reported a problem'], [/ got the held payment back$/, 'Money returned to the driver'],
    [/ paid early$/, 'Paid early'], [/ paid everything$/, 'Paid everything'], [/ moved payment /, 'A payment got more time'], [/ turned daily payment /, 'Daily payment changed'], [/ booked a repair$/, 'Repair booked'],
  ],
  dealer: [
    [/ sent an offer$/, 'Offer sent'], [/ updated an offer$/, 'Offer updated'], [/ declined a request$/, 'Request declined'], [/ received payment /, 'Payment recorded'], [/ confirmed the handover time$/, 'Handover confirmed'], [/ handed over a /, 'EV handed over'],
    [/ moved a visit$/, 'Appointment moved'], [/ cancelled a free trial$/, 'Free trial cancelled'], [/ changed the contact details$/, 'Dealer details changed'], [/ prepared a /, 'EV prepared'], [/ sent the plan /, 'Plan sent to staff'], [/ added the /, 'EV added'], [/ changed the /, 'EV changed'],
  ],
};
export const summary = (event: Activity, t: ReturnType<typeof useT>) => t(NAMES[event.actor]?.find(([words]) => words.test(event.text))?.[1] ?? 'Activity');

const TONE: Record<Activity['actor'], BadgeTone> = { admin: 'warning', dealer: 'brand', driver: 'neutral' };

/** What happened, who did it and when. The original record opens in a dialog and is never changed. */
export function AuditLog({ events }: { events: Activity[] }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [actor, setActor] = useState<'all' | Activity['actor']>('all');
  const [openId, setOpen] = useState<string>();
  const who: Record<Activity['actor'], string> = { driver: t('Driver'), dealer: t('Dealer'), admin: t('Admin') };
  const shown = events.filter((event) => (actor === 'all' || event.actor === actor) && found(search, event.text, event.id, summary(event, t)));
  const open = events.find((event) => event.id === openId);
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search activity')} label={t('Who')} filter={actor} onFilter={setActor}
        filters={[['all', t('All')], ['driver', who.driver], ['dealer', who.dealer], ['admin', who.admin]]} />
      <DataTable key={actor + search} label={t('Activity')} rows={shown} rowKey={(event) => event.id} onOpen={(event) => setOpen(event.id)} empty={<EmptyState title={t(events.length ? 'No matching events.' : 'Nothing has happened yet')} />} columns={[
        { label: t('What happened'), cell: (event) => summary(event, t) },
        { label: t('Who'), cell: (event) => <StatusBadge tone={TONE[event.actor]}>{who[event.actor]}</StatusBadge> },
        { label: t('Date'), cell: (event) => <time dateTime={event.created_at}>{recordDate(event.created_at)}</time> },
      ]} />
      {events.length >= 200 && <p className="type-caption text-text-2">{t('Only the last 200 events are here.')}</p>}
      {open && (
        <Dialog open onOpenChange={() => setOpen(undefined)}>
          <DialogContent>
            <DialogTitle>{summary(open, t)}</DialogTitle>
            <DialogDescription>{open.text}</DialogDescription>
            <SummaryList>
              <SummaryRow label={t('Who')} value={who[open.actor]} />
              <SummaryRow label={t('Date')} value={recordDate(open.created_at)} />
              <SummaryRow label="ID" value={<span className="type-caption break-all">{open.id}</span>} />
            </SummaryList>
            <Button block variant="secondary" onClick={() => setOpen(undefined)}>{t('Close')}</Button>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
