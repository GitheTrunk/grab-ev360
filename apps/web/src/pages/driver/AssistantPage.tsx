// The EV Assistant of the design: a chat in English and Khmer.
import { useContext, useEffect, useRef, useState } from 'react';
import { api, money } from '@/api';
import { LoaderCircle, RefreshCw, SendHorizontal } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { ChatBubble } from '@/components/ui/chat-bubble';
import { LanguageToggle } from '@/components/ui/language-switch';
import { Notice } from '@/components/ui/notice';
import { Suggestion } from '@/components/ui/suggestion';
import { useChat, type Message } from '@/features/assistant/Chat';
import { guideOf } from '@ev360/shared/assistant';
import { Sources } from '@/features/help/Sources';
import { FoundPlans } from '@/features/assistant/FoundPlans';
import { FIRST, useTopics, type AssistantTopic } from '@/features/assistant/useTopics';
import { useLive } from '@/hooks/useLive';
import { DriverMenu, type DriverPageProps } from '@/layouts/DriverPage';

export function AssistantPage({ v, go, error }: DriverPageProps) {
  const t = useT();
  const menu = useContext(DriverMenu);
  const state = useLive(api.assistant, 0);
  const { messages, busy, ask, tap, clear } = useChat();
  const topics = useTopics(v, (page, picks) => go(page, picks));
  const [text, setText] = useState('');
  const newest = useRef<HTMLDivElement>(null);
  const ai = state.data?.ai ?? false;
  const { driver } = v;
  const find = (id?: string) => topics.find((x) => x.id === id);
  const used = new Set(messages.map((m) => m.topic));
  const firstUp = FIRST[driver.stage].filter(find);
  // The first questions of this step, then the others the driver did not ask yet.
  const next = [...firstUp, ...topics.filter((x) => !x.quiet).map((x) => x.id)].filter((id, i, all) => !used.has(id) && all.indexOf(id) === i).slice(0, messages.length ? 3 : 4);

  // The newest question goes to the top, so the driver reads the answer from its first line.
  useEffect(() => { newest.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [messages.length]);

  const petrol = v.evs.find((e) => e.type === driver.type)?.energy.petrol_month;
  const hello = v.my_ev && v.accepted
    ? t('Hello {name}. I know your plan for the {ev}. Ask me about your payments, charging or a repair.', { name: driver.name, ev: v.accepted.ev_model })
    : v.usage && petrol
      ? t('Hello {name}. I read your records: {old}, {km} km a day and about {petrol} of petrol a month. Ask me anything about changing to an EV.', { name: driver.name, old: driver.old_vehicle, km: v.usage.km_day, petrol: money(petrol) })
      : t('Hello {name}. Ask me anything about changing to an EV.', { name: driver.name });

  const more = (topic: AssistantTopic) => <>{topic.card}{topic.page && <Button block variant="secondary" onClick={() => go(topic.page!)}>{topic.open}</Button>}</>;
  const show = (m: Message) => {
    const topic = find(m.topic);
    if (m.from === 'driver') return <ChatBubble from="driver">{m.text ?? topic?.ask ?? ''}</ChatBubble>;
    if (m.wish) return <><FoundPlans v={v} wish={m.wish} go={go} />{m.byAi && <p className="type-caption text-text-2">{t('AI helped with this answer. It can make mistakes.')}</p>}</>;
    if (m.ai) return (
      <>
        <ChatBubble from="assistant">{m.ai}</ChatBubble>
        <Sources list={[...new Map((m.guides ?? []).flatMap((id) => guideOf(id)?.sources ?? []).map((s) => [s.url || s.name, s])).values()]} />
        {m.guides?.includes('chargeplace') && <Button block variant="secondary" onClick={() => go('map')}>{t('Open the charging map')}</Button>}
        <p className="type-caption text-text-2">{t('AI helped with this answer. It can make mistakes.')}</p>
      </>
    );
    const note = m.note === 'pin' ? t('Do not write your PIN here. EV360 never asks for your PIN by phone or message.') : m.note === 'hello' ? t('Hello. What do you want to know?') : t('I do not have an answer for that yet. Try one of these questions, or open Help.');
    return <><ChatBubble from="assistant">{topic?.say ?? note}</ChatBubble>{topic && more(topic)}</>;
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-surface">
      <header className="sticky top-0 z-10 flex items-center gap-2 bg-linear-to-b from-header to-header-2 px-5 py-3 text-on-primary">
        <div className="min-w-0 flex-1"><h1 className="type-h3">{t('EV Assistant')}</h1><p className="type-caption">{t('English and Khmer')}</p></div>
        {messages.length > 0 && <Button variant="ghost" size="icon" className="size-11 text-on-primary look-hover:bg-header-2" aria-label={t('New conversation')} onClick={clear}><RefreshCw aria-hidden /></Button>}
        <LanguageToggle className="text-on-primary" />
      </header>
      <main className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-6">
        {error && <Notice tone="error">{t(error)}</Notice>}
        {!messages.length && <ChatBubble from="assistant">{hello}</ChatBubble>}
        <div role="log" aria-label={t('Conversation')} className="flex flex-col gap-4 empty:hidden">
          {messages.map((m, i) => <div key={m.id} ref={m.from === 'driver' && i >= messages.length - 2 ? newest : undefined} className="flex scroll-mt-20 flex-col gap-3">{show(m)}</div>)}
        </div>
        {busy && <p role="status" className="type-body flex items-center gap-2 text-text-2"><LoaderCircle aria-hidden className="size-5 animate-spin text-primary" />{t('Looking it up')}</p>}
        {!busy && next.length > 0 && (
          <section className="flex flex-col gap-2 pt-1">
            <h2 className="type-body-strong">{t(messages.length ? 'Ask next' : 'Try asking')}</h2>
            {next.map((id) => <Suggestion key={id} onClick={() => tap(id)}>{find(id)!.ask}</Suggestion>)}
          </section>
        )}
        <p className="type-caption text-text-2">{ai ? t('An AI writes some answers and can make mistakes. It gets your question and your plan, not your name, phone number or earnings.') : t('Answers come from your records and the list of the dealers.')} {t('The dealer confirms the final price.')}</p>
      </main>
      <div className="sticky bottom-0 z-10">
        <form className="flex items-center gap-2 bg-surface px-4 py-3 border-t border-border" onSubmit={(e) => { e.preventDefault(); const q = text.trim(); if (!q || busy) return; setText(''); void ask(q, topics.map((x) => x.id), ai, driver.stage === 'new'); }}>
          <input aria-label={t('Your question')} placeholder={t('Ask in English or Khmer')} value={text} maxLength={500} autoComplete="off" enterKeyHint="send" onChange={(e) => setText(e.target.value)} className="type-body-large h-11 min-w-0 flex-1 rounded-full bg-bubble px-4 outline-none placeholder:text-text-2 focus-visible:ring-2 focus-visible:ring-primary" />
          <button type="submit" aria-label={t('Send')} disabled={!text.trim() || busy} className="grid size-11 shrink-0 place-items-center rounded-full bg-button text-on-primary disabled:bg-disabled disabled:text-text-disabled"><SendHorizontal aria-hidden className="size-5" /></button>
        </form>
        {menu}
      </div>
    </div>
  );
}
