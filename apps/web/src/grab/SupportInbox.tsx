import { useState } from 'react';
import { ago, type GrabView } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Tag } from '../ui';
import { CHANNEL_LABEL, TICKET_LABEL, TICKET_TONE } from '../driver/help';

const CANNED = [
  'Thanks for telling us. We’re checking now and will update you in a few minutes.',
  'We’ve refunded the amount to your Grab wallet.',
  'A roadside team is on the way, about 20 minutes. Please stay somewhere safe.',
  'You can return the trial EV to the dealer any time in the 2 weeks, free of charge.',
];

type Ticket = NonNullable<GrabView['support']>[number];

export default function SupportInbox({ tickets, open, busy, reply }: {
  tickets: Ticket[];
  open: number;
  busy: boolean;
  reply: (id: string, data: { message?: string; resolve?: boolean }) => Promise<void>;
}) {
  const t = useT();
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const cur = tickets.find((x) => x.id === sel) ?? tickets.find((x) => x.status === 'open') ?? tickets[0];

  const send = async (resolve: boolean) => {
    if (!cur) return;
    await reply(cur.id, { message: draft.trim() || undefined, resolve });
    setDraft('');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between pt-3">
        <h2 className="text-lg font-bold">{t('Driver support')}</h2>
        <Tag tone={open ? 'sun' : 'grey'}>{t('{n} waiting', { n: open })}</Tag>
      </div>
      {!tickets.length ? (
        <Card className="text-sm text-mut">{t('No driver questions yet. When a driver asks for help in the app, it appears here.')}</Card>
      ) : (
        <Card className="grid gap-0 p-0! md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className="scroll-thin max-h-[420px] divide-y divide-line overflow-y-auto border-b border-line md:border-b-0 md:border-r">
            {tickets.map((x) => (
              <li key={x.id}>
                <button
                  onClick={() => { setSel(x.id); setDraft(''); }}
                  className={cx('w-full px-4 py-3 text-left', cur?.id === x.id ? 'bg-grab-light' : 'hover:bg-paper')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="truncate">{x.driver}</b>
                    <Tag tone={x.channel === 'roadside' && x.status !== 'resolved' ? 'red' : TICKET_TONE[x.status]}>
                      {x.channel === 'roadside' && x.status !== 'resolved' ? t('Roadside') : t(x.status === 'open' ? 'New' : TICKET_LABEL[x.status])}
                    </Tag>
                  </div>
                  <div className="truncate text-sm">{t(x.topic_name)}</div>
                  <div className="text-xs text-mut">{t(CHANNEL_LABEL[x.channel])} · {ago(x.updated_at)}</div>
                </button>
              </li>
            ))}
          </ul>
          {cur && (
            <div className="flex flex-col gap-3 p-4">
              <div>
                <div className="font-bold">{cur.driver} · {t(cur.topic_name)}</div>
                <div className="text-xs text-mut">
                  {cur.vehicle}{cur.plan ? ` · ${cur.plan}` : ''} · {t(CHANNEL_LABEL[cur.channel])}
                  {cur.channel !== 'chat' && cur.status === 'open' ? ` · ${t('Call the driver now')}` : ''}
                </div>
              </div>
              <div className="scroll-thin max-h-56 space-y-1.5 overflow-y-auto">
                {cur.messages.map((m, i) => (
                  <div key={i} className={cx('max-w-[85%] rounded-2xl px-3 py-2 text-sm', m.from === 'agent' ? 'ml-auto bg-grab text-white' : 'bg-paper')}>
                    {m.text}
                    <div className={cx('text-[10px]', m.from === 'agent' ? 'text-white/75' : 'text-mut')}>{m.from === 'agent' ? t('Grab support') : cur.driver} · {ago(m.at)}</div>
                  </div>
                ))}
              </div>
              {cur.status !== 'resolved' ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {CANNED.map((c) => (
                      <button key={c} onClick={() => setDraft(t(c))} className="rounded-full border border-line px-2.5 py-1 text-left text-xs hover:border-grab">
                        {t(c).length > 42 ? `${t(c).slice(0, 40)}…` : t(c)}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={2}
                    maxLength={400}
                    placeholder={t('Reply to {name}', { name: cur.driver })}
                    className="w-full rounded-xl border border-line px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <Button disabled={busy || !draft.trim()} onClick={() => send(false)}>{t('Send reply')}</Button>
                    <Button variant="ghost" className="w-auto" disabled={busy} onClick={() => send(true)}>
                      {draft.trim() ? t('Send and resolve') : t('Resolve')}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-mut">{t('Resolved. The driver can open a new question from the app.')}</p>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
