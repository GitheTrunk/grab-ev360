import type { LucideIcon } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

export interface BottomItem<K extends string = string> { key: K; label: string; icon: LucideIcon }

/** Figma "Bottom navigation": up to five places in a driver app. */
export function BottomNavigation<K extends string>({ items, active, onNavigate, className }: { items: BottomItem<K>[]; active?: K; onNavigate: (key: K) => void; className?: string }) {
  const t = useT();
  return (
    <nav data-slot="bottom-navigation" aria-label={t('Menu')} className={cn('flex min-h-20 bg-surface px-1 pt-2 pb-4 border-t border-border', className)}>
      {items.map(({ key, label, icon: Icon }) => {
        const on = key === active;
        return (
          <button key={key} type="button" aria-current={on ? 'page' : undefined} onClick={() => onNavigate(key)} className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1">
            <Icon aria-hidden className={cn('size-6', on ? 'text-primary' : 'text-text-2')} />
            <span className={on ? 'type-caption-strong text-primary-text' : 'type-caption text-text-2'}>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
