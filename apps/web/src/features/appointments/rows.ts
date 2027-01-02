import type { DealerDesk, DealerVisit } from '@ev360/contracts';
import type { CalendarTone } from '@/components/common/MonthCalendar';

export type AppointmentKind = 'check' | 'pickup' | 'repair' | 'trial' | 'back';
export interface Appointment { id: string; kind: AppointmentKind; at: string; visit: DealerVisit }

/** The words and colors of the Figma page, and one short word for the calendar. */
export const KIND: Record<AppointmentKind, [string, CalendarTone, string]> = {
  check: ['Vehicle check', 'warning', 'Check'],
  pickup: ['EV pickup', 'neutral', 'Pickup'],
  repair: ['Repair', 'neutral', 'Repair'],
  trial: ['Trial pickup', 'brand', 'Trial'],
  back: ['Trial return', 'brand', 'Return'],
};

/** Everyone who comes to the dealer. A free trial is two appointments: the driver gets the EV, and brings it back. */
export const appointments = (desk: DealerDesk): Appointment[] => desk.visits
  .flatMap((visit): Appointment[] => visit.kind === 'trial'
    ? [{ id: visit.id, kind: 'trial', at: visit.at, visit }, { id: visit.id + '-back', kind: 'back', at: visit.note, visit }]
    : [{ id: visit.id, kind: visit.kind, at: visit.at, visit }])
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

/** Only a booked visit at the dealer moves. A trial keeps its days, and a prepared EV keeps its time. */
export const canMove = ({ visit }: Appointment) => visit.kind !== 'trial' && visit.status === 'booked';
