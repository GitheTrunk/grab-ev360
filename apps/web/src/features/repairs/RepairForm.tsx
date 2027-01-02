import { useT } from '@/app/providers/Language';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { PlaceCard, TimeSlots, type Slot } from '@/features/visits/VisitPicker';

export type Problem = 'brakes' | 'tyres' | 'battery' | 'other';
const PROBLEMS: [Problem, string, string][] = [
  ['brakes', 'Brakes', 'Weak, noisy or slow to stop'],
  ['tyres', 'Tyres', 'Flat, soft or worn'],
  ['battery', 'Battery', 'Empty too fast, or a warning on the screen'],
  ['other', 'Something else', 'Tell the shop when you arrive'],
];

/** A repair is one more visit to the same dealer, so it uses the same open times. */
export function RepairForm({ problem, onProblem, slots, slot, onSlot, shop }: { problem: Problem; onProblem: (p: Problem) => void; slots: Slot[]; slot: string; onSlot: (id: string) => void; shop: { name: string; address: string } }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <h2 id="problem" className="type-h1">{t('What is the problem?')}</h2>
      <OptionGroup aria-labelledby="problem" value={problem} onValueChange={(next) => onProblem(next as Problem)}>
        {PROBLEMS.map(([id, title, detail]) => <OptionCard key={id} value={id} title={t(title)} detail={t(detail)} />)}
      </OptionGroup>
      <PlaceCard {...shop} />
      <TimeSlots slots={slots} value={slot} onChange={onSlot} label={t('When can you come?')} />
      <p className="text-text-2">{t('The shop tells you the price before it starts.')}</p>
    </div>
  );
}
