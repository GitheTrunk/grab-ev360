import { type DeclineReason } from '@/api';

export const DECLINED: Record<DeclineReason, string> = {
  stock: 'This EV is not available',
  condition: 'The old vehicle does not qualify for a trade-in',
  papers: 'Papers of the old vehicle are missing',
  loan: 'The repayment plan was not approved',
  other: 'Another reason',
};
