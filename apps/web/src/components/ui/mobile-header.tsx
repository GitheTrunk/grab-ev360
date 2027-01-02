import { ArrowLeft, CircleHelp, X } from '@/assets/icons';
import type { ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { cn } from '@/lib/utils';
import { Button } from './button';

/** Figma "Mobile header": the title of a driver page with the way back. */
export function MobileHeader({ title, onBack, children }: { title: string; onBack?: () => void; children?: ReactNode }) {
  const t = useT();
  return (
    <header data-slot="mobile-header" className={cn('sticky top-0 z-10 flex h-14 items-center gap-1 bg-surface pr-4', onBack ? 'pl-2' : 'pl-5')}>
      {onBack && <Button variant="ghost" size="icon" className="text-text" aria-label={t('Back')} onClick={onBack}><ArrowLeft aria-hidden /></Button>}
      <h1 title={title} className="type-h2 min-w-0 flex-1 truncate">{title}</h1>
      {children}
    </header>
  );
}

/** The header of the first pages: our logo, help and the way out of EV360. */
export function MiniAppHeader({ onHelp, onClose, children }: { onHelp?: () => void; onClose?: () => void; children?: ReactNode }) {
  const t = useT();
  return (
    <header data-slot="mini-app-header" className="sticky top-0 z-10 flex h-14 items-center gap-2 bg-surface pr-3 pl-5 border-b border-border">
      <img src={art.logo} alt="Grab EV360" className="h-6 w-36 min-w-0 shrink object-contain object-left" />
      <span className="flex-1" />
      {children}
      {onHelp && <Button variant="ghost" size="icon" className="size-11 text-text [&_svg]:size-5.5" aria-label={t('Help')} onClick={onHelp}><CircleHelp aria-hidden /></Button>}
      {onClose && <Button variant="ghost" size="icon" className="size-11 text-text [&_svg]:size-5.5" aria-label={t('Close EV360')} onClick={onClose}><X aria-hidden /></Button>}
    </header>
  );
}
