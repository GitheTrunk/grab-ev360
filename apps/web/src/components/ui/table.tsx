import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The table of the Figma portals: a 44 px head, rows of 60 px and a line between them. */
export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <table data-slot="table" className={cn('type-body w-full border-collapse', className)} {...props} />;
}
export function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('bg-bg text-left text-text-2', className)} {...props} />;
}
export function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={cn('divide-y divide-border border-t border-border', className)} {...props} />;
}
export function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" className={className} {...props} />;
}
export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return <th scope="col" data-slot="table-head" className={cn('type-caption-medium h-11 px-2 first:pl-4 last:pr-4', className)} {...props} />;
}
export function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td data-slot="table-cell" className={cn('h-15 px-2 py-2.5 align-middle wrap-normal **:wrap-normal **:data-[slot=status-badge]:whitespace-nowrap first:pl-4 last:pr-4', className)} {...props} />;
}
