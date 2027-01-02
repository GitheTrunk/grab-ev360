import { ChevronRight, type LucideIcon } from '@/assets/icons';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

type RowProps = { icon: LucideIcon; title: ReactNode; detail?: ReactNode; value?: ReactNode; onClick?: () => void };

/** One line in a list. With onClick it is a button that opens the next page. */
export function LinkRow({ icon: Icon, title, detail, value, onClick }: RowProps) {
  const body = (
    <>
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-mint text-forest"><Icon className="size-5" /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="type-body-strong">{title}</span>{detail && <span className="type-caption text-text-2">{detail}</span>}</span>
      {value && <span className="type-body-strong shrink-0 tabular-nums">{value}</span>}
      {onClick && <ChevronRight aria-hidden className="size-4.5 shrink-0 text-text-2" />}
    </>
  );
  const row = 'flex w-full items-center gap-3 py-3 text-left';
  return onClick ? <button type="button" onClick={onClick} className={row}>{body}</button> : <div className={row}>{body}</div>;
}

export function LinkList({ children }: { children: ReactNode }) {
  return <Card className="gap-0 divide-y divide-border px-4 py-1">{children}</Card>;
}
