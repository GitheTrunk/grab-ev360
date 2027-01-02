import { useT } from '@/app/providers/Language';
import { EmptyState } from './empty-state';
import { Skeleton } from './skeleton';

/** While a page loads, or when it could not load. */
export function LoadState({ error, retry }: { error?: string | null; retry?: () => void }) {
  const t = useT();
  return (
    <div className="mx-auto w-full max-w-[430px] px-5 py-12">
      {error
        ? <EmptyState type="error" title={t(error)} action={retry && t('Try again')} onAction={retry} />
        : <div role="status" className="flex flex-col gap-4"><span className="sr-only">{t('Loading…')}</span><Skeleton /><Skeleton /></div>}
    </div>
  );
}
