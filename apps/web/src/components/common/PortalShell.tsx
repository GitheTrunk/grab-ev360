import { Dialog as DialogPrimitive } from 'radix-ui';
import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { ThemeSwitch } from '@/components/ui/theme-switch';
import { LanguageMenu } from '@/components/ui/language-switch';
import { Sidebar, type NavItem } from '@/components/ui/sidebar';
import { TopBar, type Alert } from '@/components/ui/top-bar';

interface Props<K extends string> {
  portal: string;
  who: string;
  /** What this account may do, under the name. */
  role?: string;
  nav: NavItem<K>[];
  active: K;
  onNavigate: (key: K) => void;
  onLogOut: () => void;
  title: string;
  text?: string;
  action?: ReactNode;
  onBack?: () => void;
  alerts?: Alert[];
  children: ReactNode;
}

/** The frame of the Figma portals: Sidebar, Top bar and the page. The menu is a drawer on a phone and a rail on a tablet. */
export function PortalShell<K extends string>({ portal, who, role, nav, active, onNavigate, onLogOut, title, text, action, onBack, alerts, children }: Props<K>) {
  const t = useT();
  useEffect(() => { const before = document.title; document.title = `${title} | Grab EV360`; return () => { document.title = before; }; }, [title]);
  const [open, setOpen] = useState(false);
  const menu = { portal, items: nav, active, onLogOut, onNavigate: (key: K) => { setOpen(false); onNavigate(key); } };
  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="sticky top-0 hidden h-dvh md:block xl:hidden"><Sidebar {...menu} menu="rail" /></aside>
      <aside className="sticky top-0 hidden h-dvh xl:block"><Sidebar {...menu} /></aside>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-scrim/55 md:hidden" />
          <DialogPrimitive.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden">
            <DialogPrimitive.Title className="sr-only">{t('Menu')}</DialogPrimitive.Title>
            <Sidebar {...menu} extra={<div className="flex items-center justify-between px-3"><span className="type-body-medium">{t('Dark mode')}</span><ThemeSwitch /></div>} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-10"><TopBar title={title} name={who} detail={role} language={<><ThemeSwitch className="max-md:hidden" /><LanguageMenu compact /></>} onMenu={() => setOpen(true)} onBack={onBack} alerts={alerts} onLogOut={onLogOut} /></div>
        <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-6 md:gap-6 md:px-8 md:pt-6 md:pb-8">
          {(text || action) && <div className="flex flex-wrap items-center justify-between gap-3"><p className="type-body min-w-0 flex-1 basis-60 text-text-2">{text}</p>{action}</div>}
          {children}
        </main>
      </div>
    </div>
  );
}
