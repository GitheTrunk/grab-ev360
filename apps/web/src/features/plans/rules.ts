import type { PlanRecord, Product } from '@ev360/contracts';
import { SAFE_PCT, type DailyRule } from '@ev360/shared';

export type PlanStatus = 'waiting' | 'approved' | 'change';

/** What a dealer writes. Interest is kept as a yearly percent, the way the API stores it. */
export type PlanDraft = Pick<Product, 'name' | 'types' | 'terms' | 'min_down_pct' | 'fee_pct' | 'min_earn_month' | 'min_months_driving' | 'share_pct'> & Pick<DailyRule, 'smallest' | 'nothing_under'>;
export type PlanItem = PlanDraft & { id: string; dealer: string; status: PlanStatus; note?: string };

/** A plan from the API. Plans without a dealer were made by staff, for every dealer. */
export const planItem = ({ dealer, note, ...p }: PlanRecord): PlanItem => ({ ...p, dealer: dealer ?? 'EV360', note: note ?? undefined });

export const TERMS = [12, 24, 36];
export const MAX_FEE_MONTH = 1.5;
export const MAX_MONTHS = 36;

/** The limits every plan has to respect, in words and as a check. The API enforces them too; this shows them while the dealer writes. */
const RULES: [string, (p: PlanDraft) => boolean][] = [
  ['The driver pays 30% of earnings or less', (p) => p.share_pct <= SAFE_PCT],
  ['Not longer than 36 months', (p) => p.terms.every((n) => n <= MAX_MONTHS)],
  ['Interest is 1.5% a month or less', (p) => p.fee_pct / 12 <= MAX_FEE_MONTH],
  ['The driver keeps everything on a slow day', (p) => p.nothing_under > 0],
];
export const PLAN_RULES = RULES.map(([text]) => text);
export const planChecks = (p: PlanDraft) => RULES.map(([text, ok]) => ({ ok: ok(p), text }));
