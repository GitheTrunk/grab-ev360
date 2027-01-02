import { useT } from '@/app/providers/Language';
import { cn } from '@/lib/utils';

/** Figma "Step indicator". */
export function StepIndicator({ step, total = 4, title }: { step: number; total?: number; title: string }) {
  const t = useT();
  return (
    <div data-slot="step-indicator" className="flex flex-col gap-2">
      <p className="flex items-center gap-2"><span className="type-body-strong shrink-0 text-primary-text">{t('Step {n} of {total}', { n: step, total })}</span><span className="type-body min-w-0 flex-1 text-text-2">{title}</span></p>
      <div aria-hidden className="flex gap-1">{Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1 flex-1 rounded-full', i < step ? 'bg-primary' : 'bg-border')} />)}</div>
    </div>
  );
}
