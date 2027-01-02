import { ArrowLeft, Bell, ChevronDown, LogOut, Menu as MenuIcon } from '@/assets/icons';
import type { ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((word) => [...word][0].toUpperCase()).join('');

/** Something that waits for this person. It opens from the bell. */
export interface Alert { id: string; title: string; text: string; onOpen: () => void }

interface Props {
  title: string;
  name: string;
  detail?: string;
  language?: ReactNode;
  onMenu?: () => void;
  /** On a page inside another page. */
  onBack?: () => void;
  /** Leave it out to hide the bell. */
  alerts?: Alert[];
  onLogOut?: () => void;
}

function Alerts({ alerts }: { alerts: Alert[] }) {
  const t = useT();
  return (
    <Menu>
      <MenuTrigger aria-label={alerts.length ? t('Waiting for you: {n}', { n: alerts.length }) : t('Nothing is waiting for you')} className="relative grid size-10 shrink-0 place-items-center rounded-full border border-border bg-surface hover:bg-bg data-[state=open]:bg-bg">
        <Bell aria-hidden className="size-4.5" />
        {alerts.length > 0 && <span aria-hidden className="type-caption-strong absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-error px-1 text-on-primary tabular-nums">{alerts.length > 99 ? '99+' : alerts.length}</span>}
      </MenuTrigger>
      <MenuContent>
        <p className="type-h3 px-3 py-2">{t('Waiting for you')}</p>
        {alerts.length ? alerts.slice(0, 6).map((a) => <MenuItem key={a.id} onSelect={a.onOpen}><span className="min-w-0"><span className="type-body-medium block">{a.title}</span><span className="type-caption block text-text-2">{a.text}</span></span></MenuItem>)
          : <p className="type-body px-3 pb-3 text-text-2">{t('Nothing is waiting for you')}</p>}
      </MenuContent>
    </Menu>
  );
}

/** Figma "Top bar": the page title, the language and the account. On a phone it has the menu button. */
export function TopBar({ title, name, detail, language, onMenu, onBack, alerts, onLogOut }: Props) {
  const t = useT();
  const who = (
    <>
      <span aria-hidden className="type-body-strong grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-text">{initials(name)}</span>
      <span className="hidden max-w-56 min-w-0 text-left md:block"><span className="type-body-medium block truncate">{name}</span>{detail && <span className="type-caption block truncate text-text-2">{detail}</span>}</span>
    </>
  );
  return (
    <header data-slot="top-bar" className="flex h-16 items-center gap-3 bg-surface px-4 border-b border-border md:h-18 md:gap-4 md:px-8">
      {onMenu && !onBack && <button type="button" aria-label={t('Menu')} onClick={onMenu} className="grid size-10 shrink-0 place-items-center md:hidden"><MenuIcon aria-hidden className="size-6" /></button>}
      {onBack && <button type="button" aria-label={t('Back to the list')} onClick={onBack} className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full hover:bg-bg"><ArrowLeft aria-hidden className="size-5" /></button>}
      <h1 title={title} className="type-h3 min-w-0 flex-1 truncate md:type-h2">{title}</h1>
      {language}
      {alerts && <Alerts alerts={alerts} />}
      {onLogOut ? (
        <Menu>
          <MenuTrigger aria-label={t('Your account: {name}', { name })} className="flex items-center gap-3 rounded-full py-1 md:rounded-field md:px-2 md:hover:bg-bg md:data-[state=open]:bg-bg">
            {who}<ChevronDown aria-hidden className="hidden size-4 shrink-0 text-text-2 md:block" />
          </MenuTrigger>
          <MenuContent>
            <p className="px-3 py-2 wrap-anywhere"><span className="type-body-strong block">{name}</span>{detail && <span className="type-caption block text-text-2">{detail}</span>}</p>
            <MenuItem onSelect={onLogOut} className="border-t border-border rounded-t-none"><LogOut aria-hidden className="size-5 text-text-2" />{t('Log out')}</MenuItem>
          </MenuContent>
        </Menu>
      ) : <div className="flex items-center gap-3">{who}</div>}
    </header>
  );
}
