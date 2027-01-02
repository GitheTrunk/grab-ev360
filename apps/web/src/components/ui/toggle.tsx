import { Switch as SwitchPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Figma "Toggle": a setting that is on or off at once. */
export function Toggle({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root data-slot="toggle" className={cn('inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-border-strong p-1 outline-none transition-colors look-focus:outline-2 look-focus:outline-offset-2 look-focus:outline-primary-text disabled:opacity-50 data-[state=checked]:bg-primary-text', className)} {...props}>
      <SwitchPrimitive.Thumb className="block size-5 rounded-full bg-surface transition-transform data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
