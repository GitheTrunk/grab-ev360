import { Check } from '@/assets/icons';
import type { ReactNode } from 'react';

/** Says that a step worked, then shows what happens next. */
export function DoneScreen({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div role="status" className="flex flex-col items-center gap-4 pt-6 text-center">
        <span aria-hidden className="grid size-16 place-items-center rounded-full bg-primary text-on-primary motion-safe:animate-in motion-safe:zoom-in-50"><Check className="size-9" /></span>
        <div className="flex flex-col gap-2"><h2 className="type-h1">{title}</h2>{text && <p className="type-body-large text-text-2">{text}</p>}</div>
      </div>
      {children}
    </section>
  );
}
