import type { PlanRecord, ProductInput } from '@ev360/contracts';
import { dayToday } from '@/api';
import type { BadgeTone } from '@/components/ui/status-badge';

export type ProductState = 'on' | 'later' | 'over' | 'off' | 'archived' | 'waiting';
export const STATE: Record<ProductState, [string, BadgeTone]> = {
  on: ['On', 'success'], later: ['Starts later', 'brand'], over: ['Ended', 'neutral'], off: ['Off', 'neutral'], archived: ['Archived', 'neutral'], waiting: ['Waiting for approval', 'warning'],
};

/** What drivers notice: on, not yet, not any more, or off. */
export function stateOf(p: PlanRecord): ProductState {
  if (p.archived_at) return 'archived';
  if (p.status !== 'approved') return 'waiting';
  if (!p.active) return 'off';
  if (p.starts_on && p.starts_on > dayToday()) return 'later';
  return p.ends_on && p.ends_on < dayToday() ? 'over' : 'on';
}

export const TERMS = [6, 9, 12, 18, 24, 36];

/** A new product starts with the example of the team. Nothing here is a real offer. */
export const EMPTY: ProductInput = {
  name: '', code: null, types: [], terms: [], min_down_pct: 0, fee_pct: 12, min_earn_month: 300, min_months_driving: 6, share_pct: 30, needs_approval: false, active: false,
  smallest: 3, nothing_under: 10, min_balance: 300, max_balance: 5000, dealers: [], grace_days: 3, early_allowed: true, early_fee_pct: 0, starts_on: null, ends_on: null,
};

export const inputOf = ({ id: _id, dealer: _dealer, dealer_id: _dealerId, status: _status, note: _note, version: _version, archived_at: _archived, ...p }: PlanRecord): ProductInput => p;
