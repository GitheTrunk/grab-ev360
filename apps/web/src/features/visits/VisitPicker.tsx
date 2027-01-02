import { MapPin, Calendar } from '@/assets/icons';
import { dateTime } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { EmptyState } from '@/components/ui/empty-state';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Card, CardTitle } from '@/components/ui/card';

export type VisitKind = 'check' | 'pickup' | 'trial' | 'repair';
export interface Slot { id: string; at: string }

/** The times the dealer opened. The first one is marked, so most drivers only have to tap once. */
export function TimeSlots({ slots, value, onChange, label }: { slots: Slot[]; value: string; onChange: (id: string) => void; label: string }) {
  const t = useT();
  if (!slots.length) return <Card><EmptyState icon={Calendar} title={t('No open times now')} text={t('The dealer has to open a time first. Please look again later.')} /></Card>;
  return (
    <OptionGroup aria-label={label} value={value} onValueChange={onChange}>
      {slots.map((slot, i) => <OptionCard key={slot.id} value={slot.id} title={dateTime(slot.at)} detail={t(i ? 'Open' : 'First free time')} />)}
    </OptionGroup>
  );
}

export function PlaceCard({ name, address }: { name: string; address: string }) {
  return <LinkList><LinkRow icon={MapPin} title={name} detail={address} /></LinkList>;
}

const BRING: Record<VisitKind, string[]> = {
  check: ['Your old vehicle and all keys', 'Vehicle card and number plate', 'Your ID card', 'Loan paper, if you still owe money on it'],
  pickup: ['Your old vehicle. You leave it with the dealer', 'Vehicle card and all keys', 'Your ID card'],
  trial: ['Your ID card', 'Your driving licence', 'Your phone with the driver app'],
  repair: ['Your EV and its key', 'Your ID card'],
};
const DEALER_LOOKS = ['The papers match you and the vehicle', 'There is no unpaid loan', 'Engine, body and wheels'];

/** What the dealer needs, so nobody has to come twice. */
export function BringList({ kind, tradeIn = true }: { kind: VisitKind; tradeIn?: boolean }) {
  const t = useT();
  const items = kind === 'pickup' && !tradeIn ? ['Your ID card', 'Your driving licence'] : BRING[kind];
  return <Card><CardTitle>{t('What to bring')}</CardTitle><CheckList items={items.map((text) => ({ text: t(text) }))} /></Card>;
}

export function DealerChecks() {
  const t = useT();
  return <Card><CardTitle>{t('What the dealer checks')}</CardTitle><CheckList items={DEALER_LOOKS.map((text) => ({ text: t(text) }))} /></Card>;
}
