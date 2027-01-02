import { createContext, useContext, type ReactNode } from 'react';
import type { DriverView, EvChoice, Plan } from '@/api';
import { useT } from '@/app/providers/Language';
import { ActionBar } from '@/components/common/ActionBar';
import { LanguageToggle } from '@/components/ui/language-switch';
import { MiniAppHeader, MobileHeader } from '@/components/ui/mobile-header';
import { Notice } from '@/components/ui/notice';

/** Everything a driver page gets: what the API sent, what the driver picked, and how to move on. */
export interface DriverPageProps {
  v: DriverView;
  ev: EvChoice | null;
  plan: Plan | null;
  /** Opens a page. The picks go in the address, so the back button of the phone works. */
  go: (page: string, picks?: { ev?: string; plan?: string; offer?: string }, /** The page before is over, so Back does not open it again. */ replace?: boolean) => void;
  back: () => void;
  /** Back to the home page. */
  close: () => void;
  busy: boolean;
  error: string | null;
  /** Sends something to the API. With next, it then opens that page. done is the alert, for a step without its own page. */
  act: (send: () => Promise<DriverView>, next?: string, done?: string) => Promise<boolean>;
}

type Props = Pick<DriverPageProps, 'error'> & Partial<Pick<DriverPageProps, 'back' | 'close' | 'go'>> & { title?: string; children: ReactNode; actions?: ReactNode };

/** The menu at the bottom. DriverApp gives it to the pages a driver can start from; the steps between them have none. */
export const DriverMenu = createContext<ReactNode>(null);

/** The frame of a driver page: header, content, the main buttons and the menu at the bottom. Without a title it shows the logo, the language and the way out. */
export function DriverPage({ title, back, close, go, error, children, actions }: Props) {
  const t = useT();
  const menu = useContext(DriverMenu);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white">
      {title ? <MobileHeader title={title} onBack={back} /> : <MiniAppHeader onHelp={go && !menu ? () => go('help') : undefined} onClose={close}>{close && <LanguageToggle />}</MiniAppHeader>}
      <main className="flex flex-1 flex-col gap-4 px-5 pt-3 pb-6">
        {error && <Notice tone="error">{t(error)}</Notice>}
        {children}
        {!title && <p className="pt-2 text-center type-caption text-text-2">{t('Not an official Grab product.')}</p>}
      </main>
      {(actions || menu) && <div className="sticky bottom-0 z-10">{actions && <ActionBar above={!!menu}>{actions}</ActionBar>}{menu}</div>}
    </div>
  );
}
