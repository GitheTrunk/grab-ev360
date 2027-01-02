import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AssistantAnswer } from '@ev360/contracts';
import { Ev360Service } from '../../ev360.service.js';
import type { AssistantDto } from './assistant.dto.js';
import { checkWish, clean } from '@ev360/shared/assistant';
import { assistantFacts, onlyKnownAmounts, onlyKnownNumbers, openFacts, system, TEXTS } from './facts.js';
import { chat, isOn, readsDriver, type Turn } from './model.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const A_MINUTE = 8;
const A_DAY = 60;
const NOTHING: AssistantAnswer = { text: null, guides: [], wish: null };

/** Free questions of a driver. Without an AI the app answers from its own texts, so nothing breaks. */
@Injectable()
export class AssistantService {
  private readonly log = new Logger('Assistant');
  private readonly asked = new Map<string, number[]>();

  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  state() {
    return { ai: isOn() };
  }

  /** The AI answers only so many questions a minute, so one driver cannot send them without end. */
  private count(driverId: string) {
    const now = Date.now();
    if (this.asked.size > 5000) this.asked.clear();
    const times = (this.asked.get(driverId) ?? []).filter((at) => at > now - DAY);
    if (times.length >= A_DAY || times.filter((at) => at > now - MINUTE).length >= A_MINUTE) {
      throw new HttpException(
        'Too many questions. Wait a little and try again',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.asked.set(driverId, [...times, now]);
  }

  async ask(driverId: string, { question, lang, history = [] }: AssistantDto): Promise<AssistantAnswer> {
    if (!isOn()) return NOTHING;
    // A code of six digits can be a PIN. It stays in EV360.
    const safe = (text: string) =>
      text.replace(/(?<![\d០-៩$]|\d[.,])[\d០-៩]{6,}(?![.,]?[\d០-៩])/g, '[number removed]');
    this.count(driverId);
    const view = await this.journey.driverView(driverId);
    const facts = readsDriver() ? assistantFacts(view) : openFacts(view);
    const canChoose = view.driver.stage === 'new';
    const turns: Turn[] = history.map((turn) => ({
      role: turn.from === 'driver' ? 'user' : 'assistant',
      content: safe(turn.text),
    }));
    // The first message has to be the driver's.
    while (turns[0]?.role === 'assistant') turns.shift();
    const reply = await chat(system(lang, facts, canChoose), [
      ...turns,
      { role: 'user', content: safe(question) },
    ]);
    if ('why' in reply) {
      this.log.warn(`The AI ${reply.why}. The app shows its own text`);
      return NOTHING;
    }
    if (canChoose && /^(```(json)?\s*)?\{/.test(reply.text))
      return { ...NOTHING, wish: wishIn(reply.text, question) };
    const answer = checked(reply.text, facts, question);
    if (!answer) this.log.warn('An answer that was unsure or had an unknown number was not shown');
    return answer ?? NOTHING;
  }
}

function wishIn(text: string, question: string) {
  try {
    const read: unknown = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? '');
    return checkWish(read as Record<string, unknown> | null, clean(question));
  } catch {
    return null;
  }
}

/** The answer without its [numbers], or null when it names no text, is unsure, too long, or has a number of its own. */
function checked(text: string, facts: object, question: string): AssistantAnswer | null {
  const latin = text.replace(/[០-៩]/g, (d) => String(d.charCodeAt(0) - 0x17e0));
  const named = latin.match(/^\[([\d,\s]+)\]/);
  const said = text.slice(named?.[0].length ?? 0).trim();
  if (!named || !said || said.length > 1000 || /UNKNOWN/.test(said)) return null;
  const used = [...new Set(named[1].split(',').map(Number))].filter((n) => n !== 0);
  if (used.length > 3 || used.some((n) => !TEXTS[n - 1])) return null;
  const texts = used.map((n) => TEXTS[n - 1]);
  const source = { facts, texts: texts.map((x) => x.text) };
  if (
    !onlyKnownAmounts(said, source, question) ||
    !onlyKnownNumbers(said, JSON.stringify(source) + ' ' + question)
  )
    return null;
  return { text: said, guides: texts.map((x) => x.id), wish: null };
}
