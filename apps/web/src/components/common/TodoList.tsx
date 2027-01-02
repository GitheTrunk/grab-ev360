import { CircleCheck, type LucideIcon } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Card } from '@/components/ui/card';

/** One thing that waits for this person. The bell and the overview show the same list. */
export interface Todo { id: string; icon: LucideIcon; title: string; text: string; onOpen: () => void }

/** "To do today" on the Figma overview. */
export function TodoList({ items, limit = 6 }: { items: Todo[]; limit?: number }) {
  const t = useT();
  if (!items.length) return <Card className="flex-row items-center"><CircleCheck aria-hidden className="size-5 shrink-0 text-primary-text" /><p className="type-body">{t('Nothing is waiting for you')}</p></Card>;
  return <LinkList>{items.slice(0, limit).map((x) => <LinkRow key={x.id} icon={x.icon} title={x.title} detail={x.text} onClick={x.onOpen} />)}</LinkList>;
}
