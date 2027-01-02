import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AssistantTurn, PlanWish } from '@ev360/contracts';
import { clean, readWish } from '@ev360/shared/assistant';
import { api } from '@/api';
import { useLang } from '@/app/providers/Language';
import { isGreeting, looksLikePin, route } from './match';

/** topic: a prepared answer, drawn again in the language of now. ai: words from the AI, and guides: the guides it used.
 * wish: plans to look for in the records. note: a fixed reply. */
export type Message = { id: number; from: 'driver'; text?: string; topic?: string } | { id: number; from: 'assistant'; topic?: string; ai?: string; guides?: string[]; wish?: PlanWish; byAi?: boolean; note?: 'pin' | 'hello' | 'unknown' };
type Say = { from: 'driver'; text?: string; topic?: string } | { from: 'assistant'; topic?: string; ai?: string; guides?: string[]; wish?: PlanWish; byAi?: boolean; note?: 'pin' | 'hello' | 'unknown' };

interface Chat {
  messages: Message[];
  busy: boolean;
  /** open: the prepared answers of today. ai: the server can ask an AI. choosing: the driver can still choose a plan. */
  ask: (text: string, open: string[], ai: boolean, choosing: boolean) => Promise<void>;
  tap: (topic: string) => void;
  clear: () => void;
}

const Ctx = createContext<Chat | null>(null);
export const useChat = () => useContext(Ctx)!;

/** The conversation stays while the driver looks at other pages. It is not saved: a reload or a log out ends it. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const last = useRef(0);
  const round = useRef(0);
  const turns = useRef<AssistantTurn[]>([]);
  const add = useCallback((...next: Say[]) => setMessages((old) => [...old, ...next.map((m) => ({ ...m, id: ++last.current }) as Message)]), []);

  const ask = useCallback<Chat['ask']>(async (text, open, ai, choosing) => {
    if (looksLikePin(text)) {
      add({ from: 'driver', text: '••••••' }, { from: 'assistant', note: 'pin' });
      return;
    }
    add({ from: 'driver', text });
    const { topic, sure } = route(text, open);
    const wish = choosing && !sure && !isGreeting(text) ? readWish(clean(text)) : null;
    if (wish) return add({ from: 'assistant', wish });
    const ready: Say = topic ? { from: 'assistant', topic } : { from: 'assistant', note: isGreeting(text) ? 'hello' : 'unknown' };
    // Our own text comes at once, and danger cannot wait for a network. The AI helps when we are not sure.
    if (!ai || sure || isGreeting(text)) return add(ready);
    const mine = round.current;
    setBusy(true);
    const answer = await api.askAssistant({ question: text, lang, history: turns.current.slice(-6) }).catch(() => null);
    if (mine !== round.current) return;
    setBusy(false);
    if (answer?.wish) return add({ from: 'assistant', wish: answer.wish, byAi: true });
    const words = answer?.text;
    if (!words) return add(ready);
    turns.current = [...turns.current, { from: 'driver', text }, { from: 'assistant', text: words }];
    add({ from: 'assistant', ai: words, guides: answer.guides });
  }, [add, lang]);

  const value = useMemo<Chat>(() => ({
    messages, busy, ask,
    tap: (topic) => add({ from: 'driver', topic }, { from: 'assistant', topic }),
    clear: () => { round.current++; turns.current = []; setBusy(false); setMessages([]); },
  }), [messages, busy, ask, add]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
