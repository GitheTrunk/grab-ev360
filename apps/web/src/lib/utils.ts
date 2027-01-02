import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Our text styles (type-h2) and corners (rounded-card) are not in Tailwind, so the merger has to know them.
const twMerge = extendTailwindMerge<'type-style'>({
  extend: { theme: { radius: ['field', 'button', 'card'] }, classGroups: { 'type-style': [{ type: [() => true] }] } },
});

/** Joins class names. When two of them set the same thing, the last one wins. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
