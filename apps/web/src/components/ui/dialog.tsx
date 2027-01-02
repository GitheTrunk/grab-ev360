import { X } from '@/assets/icons';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const overlay = 'fixed inset-0 z-50 bg-scrim/55 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0';

function CloseButton() {
  const t = useT();
  return (
    <DialogPrimitive.Close aria-label={t('Close')} className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-text-2 hover:bg-bg">
      <X aria-hidden className="size-5" />
    </DialogPrimitive.Close>
  );
}

/** The Figma dialog: corner 16, padding 24, over a dark page. */
export function DialogContent({ className, children, closable = true, ...props }: ComponentProps<typeof DialogPrimitive.Content> & { closable?: boolean }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlay} />
      <DialogPrimitive.Content data-slot="dialog" className={cn('fixed top-1/2 left-1/2 z-50 max-h-[92dvh] w-[calc(100%-2rem)] max-w-100 -translate-x-1/2 -translate-y-1/2 flex flex-col gap-4 overflow-y-auto rounded-card bg-surface p-6 text-text outline-none md:max-w-120 md:gap-5 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95', className)} {...props}>
        {children}
        {closable && <CloseButton />}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn('type-h2 pr-10', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn('type-body text-text-2', className)} {...props} />;
}
