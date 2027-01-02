import { useT } from '@/app/providers/Language';
import { Card, CardTitle } from '@/components/ui/card';
import { TimelineItem } from '@/components/ui/timeline-item';

/** What happened, oldest first: who did it and when. */
export function ActivityList({ items }: { items: { text: string; who: string; when: string }[] }) {
  const t = useT();
  return (
    <Card>
      <CardTitle>{t('What happened')}</CardTitle>
      <ol>{items.map((x, i) => <TimelineItem key={x.when + x.text} state="done" title={x.text} note={`${x.who}, ${x.when}`} line={i < items.length - 1} />)}</ol>
    </Card>
  );
}
