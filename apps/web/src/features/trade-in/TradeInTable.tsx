import { useState } from 'react';
import type { DealerRequest } from '@ev360/contracts';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';

type Step = 'check' | 'waiting' | 'accepted' | 'pickup' | 'done' | 'closed';
const STEP: Record<Step, [string, BadgeTone]> = {
  check: ['Check the vehicle', 'warning'],
  waiting: ['Waiting for the driver', 'brand'],
  accepted: ['Offer accepted', 'brand'],
  pickup: ['Ready to collect', 'brand'],
  done: ['Done', 'success'],
  closed: ['Closed', 'neutral'],
};

/** One word for where a request is, from the state the API sends. */
export function requestStep(r: DealerRequest): Step {
  if (r.my_offer?.status === 'accepted') return r.stage === 'completed' ? 'done' : r.stage === 'handover' ? 'pickup' : 'accepted';
  if (r.status !== 'open' || r.declined || r.my_offer?.status === 'declined') return 'closed';
  return r.my_offer ? 'waiting' : 'check';
}

/** Figma "Trade-in offers". The driver's name shows only after the driver accepts the offer, as the API sends it. */
export function TradeInTable({ requests, onOpen, none }: { requests: DealerRequest[]; onOpen: (r: DealerRequest) => void; none?: string }) {
  const t = useT();
  return (
    <DataTable
      label={t('Trade-in offers')}
      rows={requests}
      rowKey={(r) => r.id}
      onOpen={onOpen}
      empty={none ? <EmptyState title={none} /> : <EmptyState title={t('No trade-ins yet')} text={t('New requests from drivers show here.')} />}
      columns={[
        { label: t('Request'), cell: (r) => r.number },
        { label: t('Driver'), cell: (r) => r.driver ?? <span className="text-text-2">{t('Hidden until accepted')}</span> },
        { label: t('Trade in'), cell: (r) => r.trade_in ? `${r.vehicle}, ${r.year}` : t('No trade-in') },
        { label: 'EV', cell: (r) => r.my_offer?.ev_model ?? r.ev?.model ?? '–' },
        { label: t('EV price'), cell: (r) => r.my_offer || r.ev ? money(r.my_offer?.price ?? r.ev!.price) : '–' },
        { label: t('Trade-in value'), wide: true, cell: (r) => r.my_offer ? money(r.my_offer.tradein_value) : '–' },
        { label: t('Left to pay'), wide: true, cell: (r) => r.my_offer ? money(r.my_offer.price - r.my_offer.tradein_value) : '–' },
        { label: t('Status'), cell: (r) => { const [word, tone] = STEP[requestStep(r)]; return <StatusBadge tone={tone}>{t(word)}</StatusBadge>; } },
      ]}
    />
  );
}

const GROUPS = { all: null, check: ['check'], waiting: ['waiting', 'accepted', 'pickup'], done: ['done'], closed: ['closed'] } satisfies Record<string, Step[] | null>;
type Group = keyof typeof GROUPS;

/** The whole list with search and filters. */
export function TradeInList({ requests, onOpen }: { requests: DealerRequest[]; onOpen: (r: DealerRequest) => void }) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Group>('all');
  const group: Step[] | null = GROUPS[filter];
  const shown = requests.filter((r) => (!group || group.includes(requestStep(r))) && found(search, r.number, r.driver, r.vehicle, r.ev?.model));
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search request or vehicle')} label={t('Status')} filter={filter} onFilter={setFilter}
        filters={[['all', t('All')], ['check', t('To check')], ['waiting', t('In progress')], ['done', t('Done')], ['closed', t('Closed')]]} />
      <TradeInTable key={filter + search} requests={shown} onOpen={onOpen} none={requests.length ? t('No matching requests.') : undefined} />
    </>
  );
}
