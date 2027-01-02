import { useState } from 'react';
import { Eye, Archive, Pencil } from '@/assets/icons';
import { money, type DealerEv, type InventoryView, type VType } from '@/api';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { ConfirmDialog } from '@/components/ui/alert';
import { DataTable } from '@/components/common/DataTable';
import { found, TableTools } from '@/components/common/TableTools';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { TYPE_NAME } from '@/components/vehicleTypes';

interface Props { evs: DealerEv[]; types: VType[]; units?: InventoryView['units']; canManage: boolean; busy?: boolean; onEdit: (ev: DealerEv) => void; onShow: (ev: DealerEv, shown: boolean) => void }

/** Figma "EV inventory". An EV from the shared list belongs to staff, so it has no buttons. */
export function EvTable({ evs, types, units, canManage, busy, onEdit, onShow }: Props) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | VType>('all');
  const [hiding, setHiding] = useState<DealerEv>();
  const shown = evs.filter((e) => (filter === 'all' || e.type === filter) && found(search, e.model));
  return (
    <>
      <TableTools search={search} onSearch={setSearch} placeholder={t('Search EVs')} label={t('Vehicle type')} filter={filter} onFilter={setFilter} filters={[['all', t('All')], ...types.map((x) => [x, t(TYPE_NAME[x])] as const)]} />
      <DataTable key={filter + search} label={t('EV inventory')} rows={shown} rowKey={(e) => e.id} empty={<EmptyState title={t(evs.length ? 'No matching EVs.' : 'No EVs yet')} />} columns={[
        { label: 'EV', cell: (e) => <span className="flex items-center gap-2"><img src={art.ev[e.type]} alt="" className="h-9 w-12 shrink-0 rounded-field bg-mint object-cover" />{e.model}</span> },
        { label: t('Type'), cell: (e) => t(TYPE_NAME[e.type]) },
        { label: t('Price'), cell: (e) => money(e.price) },
        { label: t('Range'), cell: (e) => t('{n} km', { n: e.range_km }) },
        { label: t('Energy for 100 km'), wide: true, cell: (e) => `${e.kwh_100km} kWh` },
        { label: t('In stock'), cell: (e) => e.stock },
        { label: t('Free trial'), cell: (e) => t(units?.some((u) => u.evId === e.id) ? 'Yes' : 'No') },
        { label: t('Status'), cell: (e) => <StatusBadge tone={!e.shown ? 'neutral' : e.stock ? 'success' : 'error'}>{t(!e.shown ? 'Hidden' : e.stock ? 'For sale' : 'Out of stock')}</StatusBadge> },
        ...(canManage ? [{ label: t('Change'), end: true, cell: (e: DealerEv) => e.mine ? (
          <span className="flex justify-end gap-1">
            <Button size="icon" variant="ghost" aria-label={t('Change {name}', { name: e.model })} onClick={() => onEdit(e)}><Pencil aria-hidden className="size-4.5!" /></Button>
            {e.shown ? <Button size="icon" variant="ghost" aria-label={t('Hide {name}', { name: e.model })} onClick={() => setHiding(e)}><Archive aria-hidden className="size-4.5!" /></Button>
              : <Button size="icon" variant="ghost" disabled={busy} aria-label={t('Show {name}', { name: e.model })} onClick={() => onShow(e, true)}><Eye aria-hidden className="size-4.5!" /></Button>}
          </span>
        ) : <span className="type-caption text-text-2">{t('Shared list')}</span> }] : []),
      ]} />
      {hiding && <ConfirmDialog open danger title={t('Hide {name}?', { name: hiding.model })} text={t('Drivers do not see it any more. You can show it again later.')} confirm={t('Hide it')} onOpenChange={() => setHiding(undefined)} onConfirm={() => { onShow(hiding, false); setHiding(undefined); }} />}
    </>
  );
}
