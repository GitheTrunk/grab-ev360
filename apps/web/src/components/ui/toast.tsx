import { CircleAlert, CircleCheck } from '@/assets/icons';
import { cn } from '@/lib/utils';

/** Figma "Toast". Only on the components page: the app says everything with the alert in alert.tsx. */
export function Toast({ tone = 'success', children }: { tone?: 'success' | 'error'; children: string }) {
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <div data-slot="toast" className={cn('flex w-full items-center gap-3 rounded-button bg-surface p-4 shadow-float border', tone === 'error' ? 'border-error' : 'border-primary-text')}>
      <Icon aria-hidden className={cn('size-5 shrink-0', tone === 'error' ? 'text-error' : 'text-primary-text')} />
      <p className="type-body-medium min-w-0 flex-1">{children}</p>
    </div>
  );
}
