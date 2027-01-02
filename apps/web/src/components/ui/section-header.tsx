import { ChevronRight } from '@/assets/icons';

/** Figma "Section header". With onMore the title opens the full list. */
export function SectionHeader({ children, onMore }: { children: string; onMore?: () => void }) {
  if (!onMore) return <h2 data-slot="section-header" className="type-h2">{children}</h2>;
  return (
    <h2 data-slot="section-header" className="type-h2">
      <button type="button" onClick={onMore} className="type-h2 flex items-center gap-2 text-left">{children}<span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-border-strong text-surface"><ChevronRight className="size-4" /></span></button>
    </h2>
  );
}
