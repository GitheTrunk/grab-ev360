import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Holds option cards or category cards. Exactly one is chosen. */
export function OptionGroup({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root data-slot="option-group" className={cn('flex flex-col gap-2', className)} {...props} />;
}

// The chosen card has a 2 px line. The second pixel lies inside, so the page does not jump when the driver taps.
const look = 'group flex w-full items-center rounded-button bg-surface text-left outline-none border border-border look-focus:outline-2 look-focus:outline-offset-2 look-focus:outline-primary-text disabled:bg-disabled data-[state=checked]:bg-primary-soft data-[state=checked]:border-primary-text data-[state=checked]:inset-ring data-[state=checked]:inset-ring-primary-text';

function RadioMark() {
  return (
    <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-surface inset-ring-2 inset-ring-border-strong group-data-[state=checked]:inset-ring-primary-text">
      <RadioGroupPrimitive.Indicator className="size-3 rounded-full bg-primary-text" />
    </span>
  );
}

type OptionProps = { title: ReactNode; detail?: ReactNode; value: string; disabled?: boolean; className?: string };

/** Figma "Option card": one choice with a title, a line of detail and the radio mark. */
export function OptionCard({ title, detail, value, disabled, invalid, className }: OptionProps & { invalid?: boolean }) {
  const id = useId();
  return (
    <RadioGroupPrimitive.Item data-slot="option-card" value={value} disabled={disabled} aria-labelledby={id} aria-describedby={detail ? id + '-detail' : undefined}
      className={cn(look, 'gap-3 p-4', invalid && 'border-error data-[state=checked]:border-error data-[state=checked]:inset-ring-error', className)}>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span id={id} className="type-h3">{title}</span>
        {detail && <span id={id + '-detail'} className="type-body text-text-2">{detail}</span>}
      </span>
      <RadioMark />
    </RadioGroupPrimitive.Item>
  );
}

/** Figma "Category card": a vehicle type with its picture. */
export function CategoryCard({ title, detail, image, value, disabled, className }: OptionProps & { image: string }) {
  const id = useId();
  return (
    <RadioGroupPrimitive.Item data-slot="category-card" value={value} disabled={disabled} aria-labelledby={id} className={cn(look, 'gap-4 p-3', className)}>
      <img src={image} alt="" className="h-19.5 w-26 shrink-0 rounded-button object-cover" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span id={id} className="type-h3">{title}</span>
        {detail && <span className="type-body text-text-2">{detail}</span>}
      </span>
      <RadioMark />
    </RadioGroupPrimitive.Item>
  );
}
