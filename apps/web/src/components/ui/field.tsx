import { Check, ChevronDown, LoaderCircle } from '@/assets/icons';
import { Label as LabelPrimitive, Select as SelectPrimitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// The line is 1 px, and 2 px in focus or with an error. The second pixel lies inside, so the text does not move.
const look = 'type-body-large w-full min-w-0 rounded-field bg-surface text-text outline-none border border-border-strong';
const states = 'placeholder:text-text-2 look-focus:border-primary-text look-focus:inset-ring look-focus:inset-ring-primary-text disabled:cursor-not-allowed disabled:bg-disabled disabled:text-text-disabled aria-invalid:border-error aria-invalid:inset-ring aria-invalid:inset-ring-error';

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root data-slot="label" className={cn('type-body-medium block', className)} {...props} />;
}

interface FieldIds { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }

/** Figma "Field": a label, one control, then help or the error. Spread the given props on the control, so screen readers read all three. */
export function Field({ label, help, error, className, children }: { label: ReactNode; help?: ReactNode; error?: ReactNode; className?: string; children: (control: FieldIds) => ReactNode }) {
  const id = useId();
  const note = error ?? help;
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-describedby': note ? id + '-note' : undefined, 'aria-invalid': error ? true : undefined })}
      {note && <p id={id + '-note'} className={cn('type-caption', error ? 'text-error-text' : 'text-text-2')}>{note}</p>}
    </div>
  );
}

/** Kind "Text". busy shows that the value is still loading. */
export function Input({ className, busy, ...props }: ComponentProps<'input'> & { busy?: boolean }) {
  const input = <input data-slot="input" aria-busy={busy || undefined} className={cn(look, states, 'h-12 px-3', busy && 'pr-10', className)} {...props} />;
  if (!busy) return input;
  return <span className="relative block">{input}<LoaderCircle aria-hidden className="absolute top-3.5 right-3 size-5 text-text-2 motion-safe:animate-spin" /></span>;
}

/** Kind "Phone". The country code is fixed. */
export function PhoneInput({ className, ...props }: ComponentProps<'input'>) {
  return (
    <span className={cn(look, 'flex h-12 items-center gap-2 px-3 has-aria-invalid:border-error has-aria-invalid:inset-ring has-aria-invalid:inset-ring-error has-disabled:bg-disabled has-focus-visible:border-primary-text has-focus-visible:inset-ring has-focus-visible:inset-ring-primary-text has-data-[look=focus]:border-primary-text has-data-[look=focus]:inset-ring has-data-[look=focus]:inset-ring-primary-text', className)}>
      <span aria-hidden className="type-body-medium shrink-0 text-text-2">+855</span>
      <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
      <input data-slot="input" type="tel" inputMode="tel" autoComplete="tel-national" className="type-body-large min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-2 disabled:text-text-disabled" {...props} />
    </span>
  );
}

/** Kind "Long text". */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(look, states, 'block min-h-18 p-3', className)} {...props} />;
}

/** Kind "Dropdown". */
export const Select = SelectPrimitive.Root;
export const SelectValue = SelectPrimitive.Value;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn(look, states, 'flex h-12 items-center gap-2 px-3 text-left data-placeholder:text-text-2', className)} {...props}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SelectPrimitive.Icon asChild><ChevronDown aria-hidden className="size-5 shrink-0 text-text-2" /></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content data-slot="select-content" position="popper" sideOffset={4} className={cn('z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-field bg-surface text-text border border-border shadow-float', className)} {...props}>
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item data-slot="select-item" className={cn('type-body-medium relative flex min-h-11 cursor-default items-center rounded-field py-2 pr-9 pl-3 outline-none select-none data-disabled:text-text-disabled data-highlighted:bg-primary-soft data-highlighted:text-primary-text', className)} {...props}>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-3"><Check aria-hidden className="size-4" /></SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
