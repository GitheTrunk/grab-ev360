import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { SummaryRow } from '@/components/ui/summary-row';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pagination, usePagination } from '@/components/ui/table-pagination';
import { cn } from '@/lib/utils';

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  /** Numbers line up on the right. */
  end?: boolean;
  /** Only from 1280 px, and in the list on a phone. For what a tablet has no room for. */
  wide?: boolean;
}

/** A table on a computer and a list of cards on a phone. The first column names the row and opens it. */
export function DataTable<T>({ columns, rows, rowKey, onOpen, label, empty, pageSize = 10 }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; onOpen?: (row: T) => void; label: string; empty: ReactNode; pageSize?: number }) {
  const { rows: shown, controls } = usePagination(rows, pageSize);
  if (!rows.length) return <Card>{empty}</Card>;
  const [first, ...rest] = columns;
  const name = (row: T) => onOpen
    ? <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(row); }} className="type-body-medium text-left underline-offset-4 group-hover:text-primary-text hover:text-primary-text hover:underline">{first.cell(row)}</button>
    : <span className="type-body-medium">{first.cell(row)}</span>;
  return (
    <div>
      <Card pad="none" className="hidden rounded-button md:block">
        <div className="overflow-x-auto">
          <Table aria-label={label}>
            <TableHeader><TableRow>{columns.map((c) => <TableHead key={c.label} className={cn(c.end && 'text-right', c.wide && 'hidden xl:table-cell')}>{c.label}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {shown.map((row) => (
                <TableRow key={rowKey(row)} onClick={onOpen && (() => onOpen(row))} className={cn('group hover:bg-bg', onOpen && 'cursor-pointer')}>
                  <TableCell>{name(row)}</TableCell>
                  {rest.map((c) => <TableCell key={c.label} className={cn(c.end && 'text-right tabular-nums', c.wide && 'hidden xl:table-cell')}>{c.cell(row)}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="border-t border-border"><Pagination {...controls} /></div>
      </Card>
      <div className="flex flex-col gap-3 md:hidden">
        <ul aria-label={label} className="flex flex-col gap-3">
          {shown.map((row) => (
            <li key={rowKey(row)}>
              <Card className="gap-2">
                <div className="type-body-strong">{name(row)}</div>
                <dl className="flex flex-col gap-2">{rest.map((c) => <SummaryRow key={c.label} label={c.label} value={c.cell(row)} />)}</dl>
              </Card>
            </li>
          ))}
        </ul>
        {controls.pages > 1 && <Pagination {...controls} />}
      </div>
    </div>
  );
}
