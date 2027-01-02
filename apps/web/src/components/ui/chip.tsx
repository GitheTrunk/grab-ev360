import { RadioGroup as RadioGroupPrimitive, ToggleGroup } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

const look = 'type-body-medium inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-surface px-3.5 text-text outline-none border border-border look-focus:outline-2 look-focus:outline-offset-2 look-focus:outline-primary-text disabled:text-text-disabled';
const on = 'bg-primary-soft border-primary-text text-primary-text';

/** Figma "Chip": a filter or a tab. */
export function Chip({ selected = false, className, ...props }: ComponentProps<'button'> & { selected?: boolean }) {
  return <button data-slot="chip" type="button" aria-pressed={selected} className={cn(look, selected && on, className)} {...props} />;
}

/** Chips where exactly one is chosen, such as $0 or $1,000. */
export function ChipGroup({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root data-slot="chip-group" className={cn('flex flex-wrap gap-2', className)} {...props} />;
}

export function ChipOption({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return <RadioGroupPrimitive.Item data-slot="chip" className={cn(look, 'data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary-text data-[state=checked]:border-primary-text', className)} {...props} />;
}

/** Figma "Filter chip": several can be on, such as the months of a repayment plan. */
export function FilterChips<T extends string | number>({ options, value, onChange, label, className }: { options: { value: T; label: ReactNode }[]; value: T[]; onChange: (next: T[]) => void; label: string; className?: string }) {
  return (
    <ToggleGroup.Root type="multiple" aria-label={label} className={cn('flex flex-wrap gap-2', className)} value={value.map(String)}
      onValueChange={(next) => onChange(options.filter((o) => next.includes(String(o.value))).map((o) => o.value))}>
      {options.map((option) => (
        <ToggleGroup.Item key={option.value} data-slot="chip" value={String(option.value)} className={cn(look, 'data-[state=on]:bg-primary-soft data-[state=on]:text-primary-text data-[state=on]:border-primary-text')}>{option.label}</ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
