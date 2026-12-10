import { useEffect, useState } from 'react';
import { ago, api, type SupportTicket, type TicketChannel, type TicketStatus } from '../api';
import { useT } from '../i18n';
import { Button, Card, cx, Tag } from '../ui';
import Guides from './guides';
import type { ScreenProps } from './screens';

const FAQ: [string, string][] = [
  [
    'My battery is running low. What should I do?',
    'Open Charge to find the nearest swap or charging station with free slots. A battery swap takes about 2 minutes. If you can’t reach one, call the hotline and we will guide you.',
  ],
  [
    'A charging payment failed but money left my account',
    'It usually comes back within 24 hours. If it doesn’t, send us a message with the station name and we will refund it to your Grab wallet.',
  ],
  [
    'How is my daily payment taken?',
    'Each evening the installment comes out of that day’s Grab earnings, and never more than 30% of what you earned. On days you don’t drive, nothing is taken.',
  ],
  [
    'I had an accident or a breakdown',
    'Get yourself safe first, then call the hotline. Care members get free roadside help and towing to a partner service center, and the EV insurance covers repairs.',
  ],
  [
    'Can I give back the trial EV?',
    'Yes. Return it to the dealer any time during the 2 weeks. There is nothing to pay and no need to buy.',
  ],
];

const FALLBACK_TOPICS = [
  { id: 'battery', name: 'Battery or range' },
  { id: 'charging', name: 'Charging or payment at a station' },
  { id: 'payment', name: 'Daily payment or my plan' },
  { id: 'accident', name: 'Accident or breakdown' },
  { id: 'vehicle', name: 'Vehicle problem' },
  { id: 'trial', name: 'Free trial or dealer offer' },
  { id: 'other', name: 'Something else' },
];

export const TICKET_TONE: Record<TicketStatus, 'sun' | 'green' | 'grey'> = { open: 'sun', answered: 'green', resolved: 'grey' };
export const TICKET_LABEL: Record<TicketStatus, string> = { open: 'Waiting for Grab', answered: 'Grab replied', resolved: 'Resolved' };
/** Driver-facing case progress: Submitted → In review → Solved. */
const CASE_STEPS = ['Submitted', 'In review', 'Solved'];
const caseStep = (tk: SupportTicket) => (tk.status === 'resolved' ? 2 : tk.status === 'answered' || tk.messages.some((m) => m.from === 'agent') ? 1 : 0);

function Row({ title, sub, onClick, tone }: { title: string; sub?: string; onClick: () => void; tone?: 'alert' }) {
  return (
    <button onClick={onClick} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper">
      <span className="min-w-0 flex-1 leading-tight">
        <span className={cx('block font-semibold', tone === 'alert' && 'text-alert')}>{title}</span>
        {sub && <span className="text-sm text-mut">{sub}</span>}
      </span>
      <span className="text-lg text-mut">›</span>
    </button>
  );
}
export const CHANNEL_LABEL: Record<TicketChannel, string> = { chat: 'Message', callback: 'Call back', roadside: 'Roadside help' };

function Calling({ hotline, onEnd }: { hotline: string; onEnd: () => void }) {
  const t = useT();
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(i);
  }, []);
  const connected = secs >= 3;
  return (
    <div className="pop absolute inset-0 z-10 flex rounded-[34px] flex-col items-center justify-between bg-ink px-6 py-16 text-white">
      <div className="text-center">
        <div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full bg-grab text-lg font-bold">24/7</div>
        <div className="text-xl font-bold">{t('Grab EV360 support')}</div>
        <div className="mt-1 text-white/70">{hotline}</div>
        <div className="mt-6 text-sm text-white/85">
          {connected
            ? t('Connected · {time}', { time: `${Math.floor((secs - 3) / 60)}:${String((secs - 3) % 60).padStart(2, '0')}` })
            : t('Calling…')}
        </div>
        {connected && <p className="mt-4 text-sm text-white/70">{t('An agent who speaks Khmer and English is on the line. In the demo, nobody is really called.')}</p>}
      </div>
      <button onClick={onEnd} className="rounded-full bg-alert px-8 py-3 font-bold">{t('End call')}</button>
    </div>
  );
}

export default function Help({ v, catalog, busy, act, go, toast }: ScreenProps) {
  const t = useT();
  const support = v.support ?? { hotline: '1800 EV 360', roadside: false, tickets: [] };
  const topics = catalog.support_topics ?? FALLBACK_TOPICS;
  const [calling, setCalling] = useState(false);
  const [faq, setFaq] = useState<number | null>(null);
  const [view, setView] = useState<'menu' | 'guides' | 'faq'>('menu');
  const [form, setForm] = useState<TicketChannel | null>(null);
  const [topic, setTopic] = useState('');
  const [msg, setMsg] = useState('');
  const [follow, setFollow] = useState<Record<string, string>>({});

  const openForm = (ch: TicketChannel) => {
    setForm(ch);
    setTopic(ch === 'roadside' ? 'accident' : '');
    setMsg(ch === 'roadside' ? t('I need roadside help at my current location.') : '');
  };
  const send = async () => {
    if (!form) return;
    const ch = form;
    await act(() => api.openTicket({ topic, channel: ch, message: msg }), undefined,
      ch === 'chat' ? t('Sent. Grab support usually replies within 5 minutes.') : ch === 'callback' ? t('Grab support will call you back within 10 minutes.') : t('Roadside help is on the way. We will call you now.'));
    setForm(null);
    setMsg('');
  };

  const active = support.tickets.filter((x) => x.status !== 'resolved');
  const solved = support.tickets.filter((x) => x.status === 'resolved');

  // A plain render function (not a component) so the reply box keeps focus while typing.
  const renderCase = (tk: SupportTicket) => {
    const step = caseStep(tk);
    return (
      <Card key={tk.id} className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="leading-tight">
            <div className="text-xs font-semibold uppercase tracking-wide text-mut">{t('Case')} #{tk.id.slice(-4).toUpperCase()} · {t(CHANNEL_LABEL[tk.channel])}</div>
            <b>{t(tk.topic_name)}</b>
          </div>
          <span className="text-xs text-mut">{ago(tk.updated_at)}</span>
        </div>
        <ol className="grid grid-cols-3 gap-1" aria-label={t('Case status')}>
          {CASE_STEPS.map((c, i) => (
            <li key={c} className="text-center">
              <div className={cx('h-1.5 rounded-full', i <= step ? 'bg-grab' : 'bg-line')} />
              <div className={cx('mt-1 text-[11px] font-semibold', i === step ? 'text-grab-dark' : i < step ? 'text-ink' : 'text-mut')}>{t(c)}</div>
            </li>
          ))}
        </ol>
        <div className="space-y-1.5">
          {tk.messages.map((m, i) => (
            <div key={i} className={cx('max-w-[85%] rounded-xl px-3 py-2 text-sm', m.from === 'driver' ? 'ml-auto bg-grab text-white' : 'bg-paper')}>
              {m.from === 'agent' && <div className="text-[11px] font-bold text-grab-dark">{t('Grab support')}</div>}
              {m.text}
            </div>
          ))}
        </div>
        {tk.status !== 'resolved' && (
          <div className="flex gap-2">
            <input
              value={follow[tk.id] ?? ''}
              onChange={(e) => setFollow({ ...follow, [tk.id]: e.target.value })}
              maxLength={400}
              placeholder={t('Write a reply')}
              className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2 text-sm"
            />
            <Button
              className="w-auto"
              disabled={busy || !(follow[tk.id] ?? '').trim()}
              onClick={async () => {
                await act(() => api.ticketMessage(tk.id, follow[tk.id]));
                setFollow({ ...follow, [tk.id]: '' });
              }}
            >
              {t('Send')}
            </Button>
          </div>
        )}
      </Card>
    );
  };

  if (view !== 'menu') {
    return (
      <div className="space-y-3">
        <button onClick={() => setView('menu')} className="text-sm font-semibold text-grab-dark">{t('Back to Help')}</button>
        {view === 'guides' ? <Guides /> : (
          <div className="space-y-2">
            <h3 className="px-1 text-sm font-bold">{t('Quick answers')}</h3>
            <Card className="divide-y divide-line p-0!">
              {FAQ.map(([q, a], i) => (
                <div key={q}>
                  <button onClick={() => setFaq(faq === i ? null : i)} aria-expanded={faq === i} className="flex min-h-12 w-full items-center gap-2 px-4 py-2.5 text-left">
                    <span className="flex-1 font-medium">{t(q)}</span>
                    <span className={cx('text-mut transition', faq === i && 'rotate-90')}>›</span>
                  </button>
                  {faq === i && <p className="px-4 pb-3 text-sm text-mut">{t(a)}</p>}
                </div>
              ))}
            </Card>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {calling && <Calling hotline={support.hotline} onEnd={() => { setCalling(false); toast(t('Call ended')); }} />}

      <div className="px-1">
        <div className="text-lg font-bold">{t('Need help? We’re here 24/7')}</div>
        <p className="text-sm text-mut">{t('Grab EV360 support speaks Khmer and English.')}</p>
      </div>

      {active.map(renderCase)}

      {form ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <b>{form === 'chat' ? t('Ask Grab support') : form === 'callback' ? t('Request a call back') : t('Roadside help')}</b>
            <button onClick={() => setForm(null)} className="text-sm font-semibold text-mut">{t('Cancel')}</button>
          </div>
          <div>
            <div className="mb-1.5 text-sm text-mut">{t('What is it about?')}</div>
            <div className="flex flex-wrap gap-1.5">
              {topics.map((tp) => (
                <button
                  key={tp.id}
                  onClick={() => setTopic(tp.id)}
                  className={cx('rounded-full border px-3 py-1.5 text-sm', topic === tp.id ? 'border-grab bg-grab-light font-semibold text-grab-dark' : 'border-line')}
                >
                  {t(tp.name)}
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            maxLength={400}
            rows={3}
            placeholder={t('Tell us what happened')}
            className="w-full rounded-xl border border-line px-3 py-2"
          />
          <Button disabled={busy || !topic || !msg.trim()} onClick={send}>
            {form === 'chat' ? t('Send message') : form === 'callback' ? t('Request call back') : t('Send roadside request')}
          </Button>
        </Card>
      ) : (
        <Card className="divide-y divide-line p-0!">
          <Row title={t('Call hotline')} sub={`${support.hotline} · ${t('free from any network')}`} onClick={() => setCalling(true)} />
          <Row title={t('Request a call back')} sub={t('We call you within 10 minutes')} onClick={() => openForm('callback')} />
          <Row title={t('Message Grab support')} sub={t('Usually answered within 5 minutes')} onClick={() => openForm('chat')} />
          {support.roadside
            ? <Row title={t('Roadside help')} sub={t('Towing and on-the-spot help, included with your plan')} tone="alert" onClick={() => openForm('roadside')} />
            : <Row title={t('Roadside help')} sub={t('Included with EV360 Care')} onClick={() => go('plans')} />}
          <Row title={t('Video guides')} sub={t('Watch how to use EV360, step by step.')} onClick={() => setView('guides')} />
          <Row title={t('Quick answers')} sub={t('Battery, charging, payments, accidents')} onClick={() => setView('faq')} />
        </Card>
      )}

      {solved.length > 0 && (
        <div className="space-y-2">
          <h3 className="px-1 text-sm font-bold">{t('Solved cases')}</h3>
          {solved.map(renderCase)}
        </div>
      )}
    </div>
  );
}
