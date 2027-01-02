import { Zap } from '@/assets/icons';
import { cn } from '@/lib/utils';

type Props = { layout?: 'tile' | 'list'; name: string; price: string; meta: string; image: string; tag: string; ribbon?: string; onClick?: () => void; className?: string };

/** Figma "EV product card": Tile for two in a row, List for one in a row. */
export function EvProductCard({ layout = 'tile', name, price, meta, image, tag, ribbon, onClick, className }: Props) {
  const list = layout === 'list';
  const body = (
    <>
      <span className={cn('relative block shrink-0 overflow-hidden bg-mint', list ? 'h-28 w-32' : 'h-32 w-full')}>
        <img src={image} alt="" loading="lazy" className="size-full object-cover" />
        <span className="type-caption-medium absolute top-2 left-2 inline-flex min-h-6 items-center rounded-full bg-tag px-2 text-surface">{tag}</span>
        {ribbon && <span className="type-caption-strong absolute bottom-0 left-0 inline-flex min-h-7 items-center rounded-tr-button bg-ribbon px-3 text-surface">{ribbon}</span>}
      </span>
      <span className={cn('flex min-w-0 flex-col gap-1 p-3', list ? 'flex-1' : 'w-full pb-4')}>
        <span className={list ? 'type-h3' : 'type-body-strong'}>{name}</span>
        <span className="type-body-strong">{price}</span>
        <span className="flex items-center gap-1"><Zap aria-hidden className="size-4 shrink-0 text-primary-text" /><span className={cn('type-body min-w-0 text-text-2', !list && 'truncate')}>{meta}</span></span>
      </span>
    </>
  );
  const classes = cn('flex w-full overflow-hidden rounded-card border border-border bg-surface text-left text-text', list ? 'items-center' : 'flex-col', className);
  return onClick ? <button data-slot="ev-product-card" type="button" onClick={onClick} className={classes}>{body}</button> : <div data-slot="ev-product-card" className={classes}>{body}</div>;
}
