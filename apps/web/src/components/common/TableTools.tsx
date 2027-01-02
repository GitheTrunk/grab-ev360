import type { ReactNode } from 'react';
import { Chip } from '@/components/ui/chip';
import { SearchField } from '@/components/ui/search-field';

interface Props<F extends string> { search: string; onSearch: (text: string) => void; placeholder: string; label: string; filters: readonly (readonly [F, string])[]; filter: F; onFilter: (filter: F) => void; children?: ReactNode }

/** The row above a table in the Figma portals: search on the left, then the filters. */
export function TableTools<F extends string>({ search, onSearch, placeholder, label, filters, filter, onFilter, children }: Props<F>) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SearchField placeholder={placeholder} value={search} onChange={onSearch} className="w-full sm:w-70" />
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">{filters.map(([key, name]) => <Chip key={key} selected={filter === key} onClick={() => onFilter(key)}>{name}</Chip>)}</div>
      {children}
    </div>
  );
}

/** True when one of the values has the searched words in it. */
export const found = (search: string, ...values: (string | null | undefined)[]) => { const term = search.trim().toLowerCase(); return !term || values.some((value) => value?.toLowerCase().includes(term)); };
