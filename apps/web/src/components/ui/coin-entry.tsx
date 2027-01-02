import { Gift, History, Zap } from '@/assets/icons';
import { cn } from '@/lib/utils';

const LOOK = {
  earned: { icon: Gift, mark: 'bg-mint text-forest', amount: 'text-primary-text' },
  used: { icon: Zap, mark: 'bg-disabled text-text', amount: 'text-text' },
  waiting: { icon: History, mark: 'bg-warning-soft text-warning-text', amount: 'text-text-2' },
} as const;

/** Figma "Coin entry": one line in the GrabCoins history. */
export function CoinEntry({ type, title, note, amount }: { type: keyof typeof LOOK; title: string; note: string; amount: string }) {
  const { icon: Icon, mark, amount: color } = LOOK[type];
  return (
    <div data-slot="coin-entry" className="flex items-center gap-3 py-3">
      <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full', mark)}><Icon className="size-5" /></span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="type-body-strong">{title}</span><span className="type-caption text-text-2">{note}</span></span>
      <span className={cn('type-body-strong shrink-0', color)}>{amount}</span>
    </div>
  );
}
