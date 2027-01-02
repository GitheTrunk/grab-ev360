import { BatteryMedium, Wifi } from '@/assets/icons';
import { cn } from '@/lib/utils';

/** Figma "Status bar". Only for pictures of a phone: a real phone draws its own. */
export function StatusBar({ on = 'light' }: { on?: 'light' | 'green' }) {
  return <div data-slot="status-bar" aria-hidden className={cn('flex h-11 items-center justify-between px-6', on === 'green' && 'text-surface')}><span className="type-body-strong">9:41</span><span className="flex items-center gap-1"><Wifi className="size-4.5" /><BatteryMedium className="size-5.5" /></span></div>;
}
