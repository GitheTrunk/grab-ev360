import { ArrowRight } from '@/assets/icons';

/** Figma "Suggestion": a question the driver can tap. */
export function Suggestion({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button data-slot="suggestion" type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-button bg-surface px-4 py-3 text-left border border-border">
      <span className="type-body-medium min-w-0 flex-1">{children}</span>
      <ArrowRight aria-hidden className="size-4.5 shrink-0 text-primary-text" />
    </button>
  );
}
