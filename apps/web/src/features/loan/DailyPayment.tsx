import { dailyTake, type DailyRule } from '@ev360/shared';
import { money } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { Notice } from '@/components/ui/notice';
import { StatusBadge } from '@/components/ui/status-badge';
import { Card, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Explains the daily payment with the driver's own normal day, before it is turned on. */
export function DailyPaymentRules({ rule, monthly, normalDay, aDay }: { /** What a working day needs, so the month is paid in time. */ aDay?: number; rule: DailyRule; monthly: number; normalDay: number }) {
  const t = useT();
  const days = [
    [t('{amount}, your normal day', { amount: money(normalDay) }), dailyTake(normalDay, monthly, rule)],
    [t('{amount}, a slow day', { amount: money(rule.nothing_under) }), dailyTake(rule.nothing_under, monthly, rule)],
    [t('Under {amount}', { amount: money(rule.nothing_under) }), 0],
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="type-h1">{t('We take {n}% of what you earn that day', { n: rule.share_pct })}</h2>
      <p className="text-text-2">{t('It stops when {amount} is paid for the month.', { amount: money(monthly, true) })}{aDay !== undefined && ' ' + t('You need about {amount} a working day.', { amount: money(aDay, true) })}</p>
      <Card pad="none">
        <Table>
          <TableHeader><TableRow><TableHead>{t('You earn in a day')}</TableHead><TableHead className="text-right">{t('We take')}</TableHead></TableRow></TableHeader>
          <TableBody>{days.map(([label, take]) => <TableRow key={label}><TableCell>{label}</TableCell><TableCell className="text-right type-body-strong tabular-nums">{money(take, true)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Card>
      <Card>
        <CardTitle>{t('The rules')}</CardTitle>
        <CheckList items={[
          { text: t('The smallest payment is {amount} a day', { amount: money(rule.smallest) }) },
          { text: t('Under {amount} a day, you keep everything', { amount: money(rule.nothing_under) }) },
          { text: t('You always keep {n}% of the day', { n: 100 - rule.share_pct }) },
          { text: t('You can stop any time') },
        ]} />
      </Card>
      <Notice>{t('If the month is short, pay the rest yourself or ask for more time.')}</Notice>
      <p className="type-caption text-text-2">{t('The driver app and the lender have to agree before money is taken from earnings.')}</p>
    </div>
  );
}

/** How far this month is, and what was taken on each day. */
export function DailyPaymentMonth({ monthly, days }: { monthly: number; days: { date: string; earned: number; taken: number }[] }) {
  const t = useT();
  const paid = Math.round(days.reduce((sum, d) => sum + d.taken, 0) * 100) / 100;
  return (
    <div className="flex flex-col gap-4">
      <Card tone="mint">
        <div className="flex items-center justify-between gap-2"><p className="type-body-medium text-forest">{t('Paid this month')}</p><StatusBadge tone={paid >= monthly ? 'success' : 'brand'}>{t(paid >= monthly ? 'Done' : 'On')}</StatusBadge></div>
        <p className="type-figure text-forest tabular-nums">{money(paid, true)}</p>
        <Progress aria-hidden value={monthly ? (paid / monthly) * 100 : 100} className="bg-white" />
        <p className="type-body-medium text-forest">{t('{amount} left this month', { amount: money(Math.max(0, monthly - paid), true) })}</p>
      </Card>
      <Card pad="none">
        <Table>
          <TableHeader><TableRow><TableHead>{t('Day')}</TableHead><TableHead className="text-right">{t('You earned')}</TableHead><TableHead className="text-right">{t('We took')}</TableHead></TableRow></TableHeader>
          <TableBody>{days.map((d) => <TableRow key={d.date}><TableCell>{d.date}</TableCell><TableCell className="text-right tabular-nums">{money(d.earned, true)}</TableCell><TableCell className="text-right type-body-strong tabular-nums">{money(d.taken, true)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </Card>
    </div>
  );
}
