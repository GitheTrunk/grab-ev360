import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { AssistantAnswer } from '@ev360/contracts';
import { Ev360Service } from '../../ev360.service.js';
import type { AssistantDto } from './assistant.dto.js';
import { assistantFacts, onlyKnownAmounts, SYSTEM } from './facts.js';

const URL = 'https://api.anthropic.com/v1/messages';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const A_MINUTE = 8;
const A_DAY = 60;
const key = () => process.env.ANTHROPIC_API_KEY?.trim() || null;

interface Reply {
  stop_reason?: string;
  content?: { type: string; text?: string }[];
}

/** Free questions of a driver. Without a key the app answers from its own list, so nothing breaks. */
@Injectable()
export class AssistantService {
  private readonly log = new Logger('Assistant');
  private readonly asked = new Map<string, number[]>();

  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  state() {
    return { ai: key() !== null };
  }

  /** Each question costs money, so one driver cannot send them without end. */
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
    const secret = key();
    if (!secret) return { text: null };
    // A code of six digits can be a PIN. It stays in EV360.
    const safe = (text: string) =>
      text.replace(/(?<![\d០-៩$]|\d[.,])[\d០-៩]{6,}(?![.,]?[\d០-៩])/g, '[number removed]');
    this.count(driverId);
    const facts = assistantFacts(await this.journey.driverView(driverId));
    const messages = history.map((turn) => ({
      role: turn.from === 'driver' ? 'user' : 'assistant',
      content: safe(turn.text),
    }));
    // The first message has to be the driver's.
    while (messages[0]?.role === 'assistant') messages.shift();
    try {
      const response = await fetch(URL, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': secret,
          'anthropic-version': '2026-10-21',
        },
        body: JSON.stringify({
          model: process.env.ASSISTANT_MODEL?.trim() || 'claude-haiku-5-5',
          max_tokens: 2000,
          output_config: { effort: 'low' },
          system: `${SYSTEM}\n\nThe app is in ${lang === 'km' ? 'Khmer' : 'English'} now.\n<facts>${JSON.stringify(facts)}</facts>`,
          messages: [...messages, { role: 'user', content: safe(question) }],
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        this.log.warn('The AI service answered ' + response.status);
        return { text: null };
      }
      const reply = (await response.json()) as Reply;
      const text = (reply.content ?? [])
        .filter((part) => part.type === 'text')
        .map((part) => part.text ?? '')
        .join('')
        .trim();
      if (reply.stop_reason !== 'end_turn' || !text || text.length > 1000) return { text: null };
      if (!onlyKnownAmounts(text, facts, question)) {
        this.log.warn('An answer with an unknown amount was not shown');
        return { text: null };
      }
      return { text };
    } catch {
      this.log.warn('The AI service did not answer');
      return { text: null };
    }
  }
}
