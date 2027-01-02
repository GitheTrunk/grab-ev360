// The guides in knowledge/: facts about EVs in Cambodia, each with its sources and the day we checked them.
import { GUIDES, type Guide } from '@ev360/shared/assistant';
import { useLang, useT } from '@/app/providers/Language';
import { ChevronRight } from '@/assets/icons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { Sources } from './Sources';

const picture = (g: Guide) => `/guides/${g.id}.webp`;

export function GuideList({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useT();
  const { lang } = useLang();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-h2">{t('Good to know in Cambodia')}</h2>
      <Card className="gap-0 divide-y divide-border px-4 py-1">
        {GUIDES.map((g) => (
          <button key={g.id} type="button" onClick={() => onOpen(g.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
            <img src={picture(g)} alt="" width={44} height={44} className="size-11 shrink-0" />
            <span className="min-w-0 flex-1 type-body-strong">{g[lang].title}</span>
            <ChevronRight aria-hidden className="size-4.5 shrink-0 text-text-2" />
          </button>
        ))}
      </Card>
    </section>
  );
}

export function GuideArticle({ guide, onMap }: { guide: Guide; onMap: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const text = guide[lang];
  return (
    <article className="flex flex-col gap-4">
      <div className="flex items-center gap-3"><img src={picture(guide)} alt="" width={64} height={64} className="size-16 shrink-0" /><h2 className="type-h1">{text.title}</h2></div>
      {guide.urgent ? <Notice tone="error">{text.short}</Notice> : <p className="rounded-card bg-mint p-4">{text.short}</p>}
      <ul className="flex list-disc flex-col gap-2 pl-5">{text.points.map((x) => <li key={x}>{x}</li>)}</ul>
      {guide.id === 'chargeplace' && <Button block onClick={onMap}>{t('Open the charging map')}</Button>}
      <Sources list={guide.sources} checked={guide.checked} />
    </article>
  );
}
