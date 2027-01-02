import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type AlertTone = 'success' | 'error' | 'warning' | 'info' | 'question';
const COLOR: Record<AlertTone, string> = { success: 'text-primary', error: 'text-error', warning: 'text-warning', info: 'text-primary-text', question: 'text-primary-text' };
/** Each sign is drawn stroke by stroke. */
const SIGN: Record<AlertTone, string[]> = {
  success: ['M25 41l11 11 20-23'],
  error: ['M29 29l22 22', 'M51 29L29 51'],
  warning: ['M40 23v22', 'M40 56.5v.5'],
  info: ['M40 24v-.5', 'M40 35v22'],
  question: ['M31 33a9 9 0 1 1 13 8c-3 1.6-4 3.4-4 7', 'M40 57.5v.5'],
};

/** The big animated sign on top of every alert. */
export function AlertSign({ tone }: { tone: AlertTone }) {
  return (
    <svg data-slot="alert-sign" aria-hidden viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className={cn('mx-auto size-20 shrink-0', COLOR[tone])}>
      <circle cx="40" cy="40" r="37" strokeWidth="3" className="fill-current/10 stroke-current/35" />
      {SIGN[tone].map((d, i) => <path key={d} d={d} pathLength={1} strokeWidth="5" className="alert-draw" style={{ animationDelay: `${0.15 + i * 0.15}s` }} />)}
    </svg>
  );
}

interface Message { id: number; tone: AlertTone; title: string; text?: string }
let queue: Message[] = [];
let last = 0;
const listeners = new Set<() => void>();
const change = (next: Message[]) => { queue = next; listeners.forEach((tell) => tell()); };
const show = (tone: AlertTone) => (title: string, text?: string) => {
  // The same message twice, for example from a double tap, is one alert.
  if (!queue.some((x) => x.tone === tone && x.title === title && x.text === text)) change([...queue, { id: ++last, tone, title, text }]);
};

/**
 * The one alert for drivers, dealers and staff. Call it from anywhere, in English: it shows the language of the page.
 * Success goes away by itself. Everything else waits for a tap. useAction() calls alert.error() for every failed action.
 */
export const alert = {
  success: show('success'),
  warning: show('warning'),
  info: show('info'),
  error: (text: string) => show('error')('That did not work', text),
};

const SECONDS = 3;

/** Shows the alerts, one after the other. The app has exactly one. */
export function Alerts() {
  const t = useT();
  const message = useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => queue[0]);
  const id = message?.id;
  const leaves = message?.tone === 'success';
  const close = () => change(queue.filter((x) => x.id !== id));
  useEffect(() => {
    if (!leaves) return;
    const timer = setTimeout(() => change(queue.filter((x) => x.id !== id)), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [id, leaves]);
  if (!message) return null;
  return (
    <Dialog key={id} open onOpenChange={close}>
      <DialogContent role="alertdialog" data-alert={message.tone} closable={false} {...(!message.text && { 'aria-describedby': undefined })} className="alert-in z-60 max-w-90 gap-4 overflow-hidden text-center md:max-w-90">
        <AlertSign tone={message.tone} />
        <div className="flex flex-col gap-2">
          <DialogTitle className="pr-0">{t(message.title)}</DialogTitle>
          {message.text && <DialogDescription>{t(message.text)}</DialogDescription>}
        </div>
        <Button block onClick={close}>{t('OK')}</Button>
        {leaves && <span aria-hidden className="alert-time absolute inset-x-0 bottom-0 h-1 origin-left bg-primary" style={{ animationDuration: `${SECONDS}s` }} />}
      </DialogContent>
    </Dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  text: ReactNode;
  children?: ReactNode;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  busy?: boolean;
  /** false keeps the confirm button off, for example until a reason is written. */
  ready?: boolean;
  /** What the second button does. Without it, it closes the question. */
  onCancel?: () => void;
  onConfirm: () => void;
}

/** The same alert as a question, before a step that is hard to take back. While it is busy, it cannot be closed or sent twice. */
export function ConfirmDialog({ open, onOpenChange, title, text, children, confirm, cancel, danger, busy, ready = true, onCancel, onConfirm }: ConfirmProps) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogContent closable={false} className="alert-in md:max-w-105">
        <AlertSign tone={danger ? 'warning' : 'question'} />
        <div className="flex flex-col gap-2 text-center"><DialogTitle className="pr-0">{title}</DialogTitle><DialogDescription>{text}</DialogDescription></div>
        {children}
        <div className="grid gap-2 sm:grid-cols-2">
          <Button block className="sm:order-last" variant={danger ? 'destructive' : 'primary'} busy={busy} disabled={!ready} onClick={onConfirm}>{confirm}</Button>
          <Button block variant="secondary" disabled={busy} onClick={onCancel ?? (() => onOpenChange(false))}>{cancel ?? t('Go back')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
