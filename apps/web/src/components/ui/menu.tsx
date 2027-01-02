import { DropdownMenu } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

/** The small list that opens under a button in the Top bar. */
export function MenuContent({ className, ...props }: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content data-slot="menu" align="end" sideOffset={8} collisionPadding={16}
        className={cn('z-50 max-h-(--radix-dropdown-menu-content-available-height) w-72 overflow-y-auto rounded-button border border-border bg-surface p-2 text-text shadow-float outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0', className)} {...props} />
    </DropdownMenu.Portal>
  );
}

export function MenuItem({ className, ...props }: ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item data-slot="menu-item" className={cn('type-body-medium flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-field px-3 py-2 outline-none data-highlighted:bg-bg', className)} {...props} />;
}
