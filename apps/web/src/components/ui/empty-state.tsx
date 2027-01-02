import { CircleAlert, FileText, type LucideIcon } from '@/assets/icons';

/** Figma "Empty state": a list with nothing in it, or a page that did not load. */
export function EmptyState({ type = 'empty', icon, title, text, action, onAction }: { type?: 'empty' | 'error'; icon?: LucideIcon; title: string; text?: string; action?: string; onAction?: () => void }) {
  const Icon = icon ?? (type === 'error' ? CircleAlert : FileText);
  return (
    <div data-slot="empty-state" role={type === 'error' ? 'alert' : undefined} className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <Icon aria-hidden className={type === 'error' ? 'size-8 text-error' : 'size-8 text-text-2'} />
      <p className="type-h3">{title}</p>
      {text && <p className="type-body text-text-2">{text}</p>}
      {action && <button type="button" onClick={onAction} className="type-button-small min-h-10 rounded-field bg-surface px-4 text-primary-text inset-ring inset-ring-primary-text">{action}</button>}
    </div>
  );
}
