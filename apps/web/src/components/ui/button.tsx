import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from '@/assets/icons';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 text-center outline-none transition-colors disabled:text-text-disabled look-focus:inset-ring-[3px] look-focus:inset-ring-forest [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        /** One on a page. */
        primary: 'bg-button text-on-primary look-hover:bg-button-hover disabled:bg-disabled',
        secondary: 'bg-mint text-forest look-hover:bg-primary-soft disabled:bg-disabled',
        ghost: 'text-primary-text look-hover:bg-primary-soft disabled:bg-transparent',
        /** Starts something serious, such as Decline. */
        danger: 'border border-error bg-surface text-error-text look-hover:bg-error-soft disabled:border-disabled disabled:bg-disabled',
        /** Only the last step of something that cannot be undone. */
        destructive: 'bg-error text-on-primary look-hover:bg-error-text dark:look-hover:bg-error disabled:bg-disabled',
      },
      size: {
        /** Driver pages. */
        l: 'type-button min-h-12 rounded-button px-4 py-1.5 [&_svg]:size-4.5',
        /** Dealer and staff pages. */
        m: 'type-button-small min-h-10 rounded-full px-3 py-1 [&_svg]:size-4.5',
        /** Only an icon. Give it an aria-label. */
        icon: 'size-10 rounded-full [&_svg]:size-6',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'primary', size: 'l', block: false },
  },
);

export type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean; busy?: boolean };

/** Figma "Button". busy is the Loading state: it shows a spinner and stops a second tap. */
export function Button({ className, variant, size, block, asChild, busy, disabled, children, ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, block }), busy && 'pointer-events-none', className);
  if (asChild) return <Slot.Root data-slot="button" className={classes} {...props}>{children}</Slot.Root>;
  return (
    <button data-slot="button" type="button" className={classes} disabled={disabled} aria-disabled={busy || undefined} aria-busy={busy || undefined} {...props}
      onClick={(event) => { if (busy) event.preventDefault(); else props.onClick?.(event); }}>
      {busy && <LoaderCircle aria-hidden className="motion-safe:animate-spin" />}
      {children}
    </button>
  );
}
