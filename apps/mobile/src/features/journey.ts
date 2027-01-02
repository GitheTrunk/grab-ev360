import type { DeclineReason, DriverOffer, DriverView, Stage, Unit, VType } from '@ev360/contracts';

export function access(view: DriverView | null, reviewed: boolean) {
  if (!view) return 'sign-in';
  return view.driver.stage === 'new' && !reviewed ? 'onboarding' : 'tabs';
}

export const vehicleTypes: VType[] = ['2W', '3W', '4W'];

export const declineReason = {
  stock: 'Out of stock',
  condition: 'Vehicle condition',
  papers: 'Vehicle documents',
  loan: 'Outstanding loan',
  other: 'Other reason',
} as const satisfies Record<DeclineReason, string>;

/** A refresh may replace an existing offer without changing its identifier. */
export function sameOffer(reviewed: DriverOffer, current: DriverOffer) {
  return current.id === reviewed.id && current.status === 'sent' &&
    current.price === reviewed.price && current.months === reviewed.months &&
    current.tradein_value === reviewed.tradein_value && current.monthly === reviewed.monthly &&
    current.cash_down === reviewed.cash_down && current.affordable === reviewed.affordable;
}

export const nextAction = {
  new: 'Choose your EV',
  requested: 'See offers',
  accepted: 'Pick a handover time',
  handover: 'Handover',
  completed: 'My EV',
} as const satisfies Record<Stage, string>;

export function requestStatus({ driver, offers, all_declined }: DriverView) {
  switch (driver.stage) {
    case 'new': return 'You have no open request.';
    case 'requested':
      if (offers.some(offer => offer.status === 'sent')) return 'Offers ready to review';
      return all_declined ? 'No dealers can make an offer.' : 'Waiting for dealers';
    case 'accepted': return 'Offer accepted';
    case 'handover': return driver.handover_ok ? 'Handover confirmed' : 'Waiting for the dealer to confirm.';
    case 'completed': return 'Handover completed';
  }
}

/** Never substitute a different model on a booking opened from a specific vehicle. */
export function trialUnits(units: Unit[], evId?: string) {
  return evId ? units.filter(unit => unit.evId === evId) : units;
}

export function nextStep(stage: Stage) {
  switch (stage) {
    case 'new': return '/marketplace';
    case 'requested': return '/offers';
    case 'accepted':
    case 'handover': return '/handover';
    case 'completed': return '/payments';
  }
}

export function normalizeNumber(input: string) {
  return input.replace(/[០-៩]/g, digit => String(digit.charCodeAt(0) - '០'.charCodeAt(0)));
}

export function validAmount(input: string, max: number) {
  return /^\d+(?:\.\d{1,2})?$/.test(input.trim()) && Number(input) <= max;
}

export function startAt(day: number, hour: number) {
  const at = new Date();
  at.setDate(at.getDate() + day);
  at.setHours(hour, 0, 0, 0);
  return at;
}

/** Translate only known server messages. Unexpected details never appear in the driver UI. */
export function driverError(error: unknown, signedIn: boolean) {
  if (!signedIn) return 'Could not sign in. Check your details and connection.';
  switch (error instanceof Error ? error.message : '') {
    case 'Wrong PIN': return 'Wrong PIN. Try again.';
    case 'This EV is out of stock':
    case 'This EV is out of stock. Choose another one': return 'This EV is out of stock. Choose another one.';
    case 'This offer is above your safe limit': return 'This offer is above your limit.';
    case 'Pick a handover time in the future': return 'Choose a future time.';
    case 'Check the next payment':
    case 'Already recorded': return 'Refresh to check your payment schedule.';
    case 'You have already asked for offers':
    case 'The request or plan changed. Check it again':
    case 'This repayment plan is not open to you any more. Choose again':
      return 'Refresh to see your latest request and plans.';
    case 'Offer not found':
    case 'The dealer just changed this offer. Check it again': return 'Refresh to see the latest offers.';
    default: return 'Could not save. Refresh to check the latest details.';
  }
}
