import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, type LucideIcon } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/utils';

export interface NavItem<K extends string = string> { key: K; label: string; icon: LucideIcon; count?: number; /** The address of the page, so it can open in a new tab. */ to?: string }

type RowProps = { label: string; icon: LucideIcon; count?: number; to?: string; on?: boolean; rail?: boolean; onClick: () => void };

function Row({ label, icon: Icon, count, to, on, rail, onClick }: RowProps) {
  const row = {
    title: rail ? label : undefined, 'aria-label': rail ? label : undefined, 'aria-current': on ? 'page' as const : undefined, onClick,
    className: cn('relative flex min-h-12 w-full items-center gap-3 rounded-field text-left', rail ? 'justify-center' : 'px-3', on ? 'bg-primary-soft text-primary-text' : 'hover:bg-bg'),
  };
  const inside = (
    <>
      <Icon aria-hidden className={cn('size-5 shrink-0', !on && 'text-text-2')} />
      {!rail && <span className="type-body-medium min-w-0 flex-1">{label}</span>}
      {!!count && <span className={cn('type-caption-strong grid min-w-5 place-items-center rounded-full bg-warning-soft px-1.5 py-0.5 text-warning-text tabular-nums', rail && 'absolute top-0.5 right-0.5')}>{count}</span>}
    </>
  );
  return to ? <Link to={to} {...row}>{inside}</Link> : <button type="button" {...row}>{inside}</button>;
}

type Props<K extends string> = { portal: string; items: NavItem<K>[]; active?: K; onNavigate: (key: K) => void; onLogOut: () => void; menu?: 'open' | 'rail'; /** Above Log out, in the drawer of a phone. */ extra?: ReactNode; className?: string };

/** Figma "Sidebar": Open from 1280 px, Rail from 768 to 1279 px, and behind the menu button on a phone. */
export function Sidebar<K extends string>({ portal, items, active, onNavigate, onLogOut, menu = 'open', extra, className }: Props<K>) {
  const t = useT();
  const rail = menu === 'rail';
  return (
    <div data-slot="sidebar" className={cn('flex h-full shrink-0 flex-col gap-4 overflow-y-auto bg-surface border-r border-border', rail ? 'w-18 items-center px-3 py-4' : 'w-62 px-4 py-6', className)}>
      {rail ? <img src={art.mark} alt="Grab EV360" className="size-12 shrink-0 rounded-field object-contain" /> : <Logo className="my-3 h-auto w-48 shrink-0" />}
      {!rail && <p className="type-caption-medium text-text-2">{portal}</p>}
      <nav aria-label={t('Menu')} className="flex w-full flex-1 flex-col gap-1">{items.map(({ key, ...item }) => <Row key={key} {...item} rail={rail} on={key === active} onClick={() => onNavigate(key)} />)}</nav>
      {extra}
      <Row label={t('Log out')} icon={LogOut} rail={rail} onClick={onLogOut} />
    </div>
  );
}
