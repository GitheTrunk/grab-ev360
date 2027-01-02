import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The main buttons at the bottom of a driver page. At most two: the next step, and the way out. above: the menu is under it. */
export function ActionBar({ children, above }: { children: ReactNode; above?: boolean }) {
  return <div className={cn('flex flex-col gap-2 bg-surface px-5 pt-3 border-t border-border [&>button]:w-full', above ? 'pb-3' : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]')}>{children}</div>;
}
