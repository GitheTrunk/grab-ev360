import { Moon, Sun } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';
import { setTheme, useTheme } from '@/services/preferences';

/** Light or dark. Only icons: the round part slides, and the sun turns into the moon. */
export function ThemeSwitch({ className }: { className?: string }) {
  const t = useT();
  const dark = useTheme() === 'dark';
  const icon = 'absolute size-4 motion-safe:transition-all motion-safe:duration-300';
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label={t('Dark mode')} title={t('Dark mode')} data-slot="theme-switch"
      onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); setTheme(dark ? 'light' : 'dark', { x: box.left + box.width / 2, y: box.top + box.height / 2 }); }}
      className={cn('grid h-11 shrink-0 place-items-center', className)}>
      <span aria-hidden className={cn('relative flex h-8 w-15 items-center justify-between rounded-full border px-2 motion-safe:transition-colors motion-safe:duration-300', dark ? 'border-border-strong bg-bg text-text-2' : 'border-border-strong bg-warning-soft text-text-2')}>
        <Sun className="size-3.5" /><Moon className="size-3.5" />
        <span className={cn('absolute left-0.5 grid size-6.5 place-items-center rounded-full shadow-sm motion-safe:transition-transform motion-safe:duration-300', dark ? 'translate-x-7 bg-primary-text text-surface' : 'bg-surface text-warning-text')}>
          <Sun className={cn(icon, dark ? 'scale-0 -rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100')} />
          <Moon className={cn(icon, dark ? 'scale-100 rotate-0 opacity-100' : 'scale-0 rotate-90 opacity-0')} />
        </span>
      </span>
    </button>
  );
}
