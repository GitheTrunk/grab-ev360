import { Search, X } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

/** Figma "Search field". The cross shows when there is something to clear. */
export function SearchField({ value, onChange, placeholder, className }: { value: string; onChange: (text: string) => void; placeholder: string; className?: string }) {
  const t = useT();
  return (
    <div className={cn('flex h-10 w-70 max-w-full items-center gap-2 rounded-field bg-surface px-3 border border-border-strong has-focus-visible:border-primary-text has-focus-visible:inset-ring has-focus-visible:inset-ring-primary-text', className)}>
      <Search aria-hidden className="size-4.5 shrink-0 text-text-2" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)}
        className="type-body min-w-0 flex-1 appearance-none truncate bg-transparent outline-none placeholder:text-text-2 [&::-webkit-search-cancel-button]:hidden" />
      {value && <button type="button" aria-label={t('Clear')} onClick={() => onChange('')} className="relative shrink-0 text-text-2 after:absolute after:-inset-3"><X aria-hidden className="size-4" /></button>}
    </div>
  );
}
