import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AssistantTurn } from '@ev360/contracts';
import { api } from '@/api';
import { useLang } from '@/app/providers/Language';
import { isGreeting, looksLikePin, matchTopic } from './match';

/** topic: a prepared answer, drawn again in the language of now. ai: words from the AI. note: a fixed reply. */
export type Message = { id: number; from: 'driver'; text?: string; topic?: string } | { id: number; from: 'assistant'; topic?: string; ai?: string; note?: 'pin' | 'hello' | 'unknown' };
type Say = { from: 'driver'; text?: string; topic?: string } | { from: 'assistant'; topic?: string; ai?: string; note?: 'pin' | 'hello' | 'unknown' };

interface Chat {
  messages: Message[];
  busy: boolean;
  /** open: the prepared answers of today. ai: the server can ask an AI. */
  ask: (text: string, open: string[], ai: boolean) => Promise<void>;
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

  const ask = useCallback<Chat['ask']>(async (text, open, ai) => {
    if (looksLikePin(text)) {
      add({ from: 'driver', text: '••••••' }, { from: 'assistant', note: 'pin' });
      return;
    }
    add({ from: 'driver', text });
    const topic = matchTopic(text, open);
    const ready: Say = topic ? { from: 'assistant', topic } : { from: 'assistant', note: isGreeting(text) ? 'hello' : 'unknown' };
    // Danger cannot wait for a network, and a greeting does not need one.
    if (!ai || topic === 'safe' || isGreeting(text)) return add(ready);
    const mine = round.current;
    setBusy(true);
    const words = await api.askAssistant({ question: text, lang, history: turns.current.slice(-6) }).then((x) => x.text, () => null);
    if (mine !== round.current) return;
    setBusy(false);
    if (!words) return add(ready);
    turns.current = [...turns.current, { from: 'driver', text }, { from: 'assistant', text: words }];
    add({ from: 'assistant', ai: words, ...(topic && { topic }) });
  }, [add, lang]);

  const value = useMemo<Chat>(() => ({
    messages, busy, ask,
    tap: (topic) => add({ from: 'driver', topic }, { from: 'assistant', topic }),
    clear: () => { round.current++; turns.current = []; setBusy(false); setMessages([]); },
  }), [messages, busy, ask, add]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
