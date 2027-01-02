import type { ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { CheckList, type Check } from '@/components/common/CheckList';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { Card } from '@/components/ui/card';

export type Source = 'grab' | 'you' | 'calculated' | 'estimate' | 'choice';
const SOURCE: Record<Source, [string, BadgeTone]> = {
  grab: ['From the driver app', 'brand'],
  you: ['You told us', 'neutral'],
  calculated: ['Calculated', 'neutral'],
  estimate: ['Estimate', 'warning'],
  choice: ['You choose', 'neutral'],
};

/** Shows which numbers made the plan, where each one comes from, and the rules we checked. */
export function HowChosen({ limit, share, inputs, rules }: { limit: string; share: number; inputs: { label: string; value: ReactNode; from: Source }[]; rules: Check[] }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <Card tone="mint" className="gap-1">
        <p className="type-body-medium text-forest">{t('Most you can safely pay')}</p>
        <p className="flex flex-wrap items-baseline gap-x-2"><b className="type-figure text-forest tabular-nums">{limit}</b>{t('a month')}</p>
        <p>{t('{n}% of your earnings. You keep {rest}%.', { n: share, rest: 100 - share })}</p>
      </Card>
      <h2 className="type-h2">{t('What we use')}</h2>
      <Card pad="none" className="divide-y divide-border">
        {inputs.map(({ label, value, from }) => (
          <div key={label} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0"><p className="type-body text-text-2">{label}</p><p className="type-body-strong">{value}</p></div>
            <StatusBadge tone={SOURCE[from][1]}>{t(SOURCE[from][0])}</StatusBadge>
          </div>
        ))}
      </Card>
      <h2 className="type-h2">{t('What we check')}</h2>
      <CheckList items={rules} />
      <p className="type-body text-text-2">{t('We do not show a plan that fails one check. The dealer does not see your earnings.')}</p>
    </div>
  );
}
