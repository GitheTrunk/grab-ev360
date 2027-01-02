import { useT } from '@/app/providers/Language';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

/** Somebody switched every part of the overview off. */
export function NothingOn({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return <Card><EmptyState title={t('Every part of this page is off')} action={t('Open the settings')} onAction={onOpen} /></Card>;
}
