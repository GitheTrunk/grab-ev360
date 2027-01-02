import { Phone } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Notice } from '@/components/ui/notice';
import { TOPICS, type Topic } from './topics';

/** The list of guides. phone and hours come from the owner; without them the contact line is left out. */
export function HelpCenter({ onOpen, contact }: { onOpen: (id: string) => void; contact?: { phone: string; hours: string } }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      {(['ev', 'money'] as const).map((group) => (
        <section key={group} className="flex flex-col gap-2">
          <h2 className="type-h2">{t(group === 'ev' ? 'EV guide' : 'Trade-in and money')}</h2>
          <LinkList>{TOPICS.filter((x) => x.group === group).map((x) => <LinkRow key={x.id} icon={x.icon} title={t(x.title)} detail={t(x.detail)} onClick={() => onOpen(x.id)} />)}</LinkList>
        </section>
      ))}
      {contact && <LinkList><a href={'tel:' + contact.phone.replace(/\s/g, '')} className="block hover:bg-bg"><LinkRow icon={Phone} title={contact.phone} detail={contact.hours} /></a></LinkList>}
    </div>
  );
}

export function HelpArticle({ topic }: { topic: Topic }) {
  const t = useT();
  return (
    <article className="flex flex-col gap-4">
      <h2 className="type-h1">{t(topic.title)}</h2>
      {topic.warning && <Notice tone="warning">{t(topic.warning)}</Notice>}
      <ol className="flex flex-col gap-4">
        {topic.steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-mint type-body-strong text-forest">{i + 1}</span>
            <div className="min-w-0"><p className="type-body-strong">{t(title)}</p><p className="text-text-2">{t(text)}</p></div>
          </li>
        ))}
      </ol>
    </article>
  );
}
