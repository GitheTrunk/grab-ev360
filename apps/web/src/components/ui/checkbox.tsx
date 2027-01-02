import { Check } from '@/assets/icons';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Figma "Checkbox": Off, On and Error. aria-invalid is the Error state. */
export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root data-slot="checkbox" className={cn('grid size-6 shrink-0 place-items-center rounded-field bg-surface outline-none inset-ring-2 inset-ring-border-strong look-focus:outline-2 look-focus:outline-offset-2 look-focus:outline-primary-text disabled:opacity-50 aria-invalid:inset-ring-error data-[state=checked]:bg-primary-text data-[state=checked]:text-surface data-[state=checked]:inset-ring-primary-text', className)} {...props}>
      <CheckboxPrimitive.Indicator><Check aria-hidden className="size-4" /></CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

/** A tick box with its sentence. The whole line can be tapped. */
export function CheckboxRow({ children, checked, onChange, disabled, invalid }: { children: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; invalid?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} className="mt-2" aria-invalid={invalid || undefined} checked={checked} disabled={disabled} onCheckedChange={(on) => onChange(on === true)} />
      <label htmlFor={id} className="type-body min-w-0 flex-1 cursor-pointer py-2.5">{children}</label>
    </div>
  );
}
