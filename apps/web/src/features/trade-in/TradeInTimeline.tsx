import { useT } from '@/app/providers/Language';
import { Card } from '@/components/ui/card';
import { TimelineItem } from '@/components/ui/timeline-item';

const STEPS = [
  ['sent', 'Trade-in sent', 'The dealer can see it now'],
  ['check', 'Vehicle check', 'The dealer looks at your old vehicle'],
  ['offer', 'Final offer', 'You accept or decline'],
  ['payment', 'Safe payment', 'From your earnings or with KHQR'],
  ['pickup', 'Collect your EV', 'You choose the time'],
] as const;
export type TradeInStep = (typeof STEPS)[number][0];

/** Where the trade-in is, and what comes next. notes replaces a line with the real date and place. */
export function TradeInTimeline({ now, notes = {} }: { now: TradeInStep | 'done'; notes?: Partial<Record<TradeInStep, string>> }) {
  const t = useT();
  const at = now === 'done' ? STEPS.length : STEPS.findIndex(([id]) => id === now);
  return (
    <Card>
      <ol>
        {STEPS.map(([id, title, detail], i) => (
          <TimelineItem key={id} state={i < at ? 'done' : i === at ? 'current' : 'upcoming'} title={t(title)} note={notes[id] ?? t(detail)} line={i < STEPS.length - 1} />
        ))}
      </ol>
    </Card>
  );
}
