import { ChevronLeft, ChevronRight } from '@/assets/icons';
import { useState } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

export function usePagination<T>(items: T[], size = 10) {
  const [selected, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(0, Math.min(selected, pages - 1));
  return { rows: items.slice(page * size, (page + 1) * size), controls: { page, pages, size, count: items.length, setPage } };
}

/** Up to five page numbers around the page that is open. */
const near = (page: number, pages: number) => { const first = Math.max(0, Math.min(page - 2, pages - 5)); return Array.from({ length: Math.min(5, pages) }, (_, i) => first + i); };

/** Figma "Pagination": under every table. */
export function Pagination({ page, pages, size, count, setPage }: { page: number; pages: number; size: number; count: number; setPage: (index: number) => void }) {
  const t = useT();
  const step = 'grid size-9 place-items-center rounded-field disabled:text-text-disabled';
  return (
    <nav data-slot="pagination" aria-label={t('Pages')} className="flex min-h-14 items-center justify-between gap-2 px-4">
      <p aria-live="polite" className="type-body min-w-0 flex-1 text-text-2">{t('Showing {from} to {to} of {total}', { from: count ? page * size + 1 : 0, to: Math.min(count, (page + 1) * size), total: count })}</p>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={t('Previous')} disabled={!page} onClick={() => setPage(page - 1)} className={step}><ChevronLeft aria-hidden className="size-4.5" /></button>
        {near(page, pages).map((i) => <button key={i} type="button" aria-label={t('Page {n}', { n: i + 1 })} aria-current={i === page ? 'page' : undefined} onClick={() => setPage(i)} className={cn(step, 'type-body-medium', i === page && 'bg-primary-soft text-primary-text')}>{i + 1}</button>)}
        <button type="button" aria-label={t('Next')} disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className={step}><ChevronRight aria-hidden className="size-4.5" /></button>
      </div>
    </nav>
  );
}
