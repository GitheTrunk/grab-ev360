import { useState } from 'react';
import { ChevronDown } from '@/assets/icons';
import type { LoanView, Repayments } from '@ev360/contracts';
import { addMonths, loanStatus, type Loan } from '@ev360/shared';
import { day, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { StatusBadge, type BadgeTone } from '@/components/ui/status-badge';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Card, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** The top of My plan: what is still owed, what is paid, and how the next payment splits. */
export function LoanOverview({ loan, repayments: r, last }: { /** The day of the last payment. */ last?: string; loan: Loan; repayments: Pick<Repayments, 'paid_count' | 'count' | 'late' | 'next'> }) {
  const t = useT();
  const s = loanStatus(loan, r.paid_count);
  const over = !r.next;
  return (
    <div className="flex flex-col gap-4">
      <Card tone="mint">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="type-body-medium text-forest">{t('Outstanding amount')}</h2>
          {over ? <StatusBadge tone="success">{t('Finished')}</StatusBadge> : r.late > 0 ? <StatusBadge tone="error">{t('{n} overdue', { n: r.late })}</StatusBadge> : <StatusBadge tone="success">{t('On time')}</StatusBadge>}
        </div>
        <p className="type-figure text-forest tabular-nums">{money(s.outstanding, true)}</p>
        <Progress aria-hidden value={r.count ? (r.paid_count / r.count) * 100 : 100} className="bg-white" />
        <p className="type-body-medium text-forest">{t('{n} of {total} payments done', { n: r.paid_count, total: r.count })}</p>
        {last && !over && <p className="type-caption -mt-2 text-text-2">{t('Last one {date}', { date: day(last) })}</p>}
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-button bg-white p-3"><dt className="type-body text-text-2">{t('Principal paid')}</dt><dd className="type-h3 tabular-nums">{money(s.principal_paid, true)}</dd></div>
          <div className="rounded-button bg-white p-3"><dt className="type-body text-text-2">{t('Interest paid')}</dt><dd className="type-h3 tabular-nums">{money(s.interest_paid, true)}</dd></div>
        </dl>
      </Card>
      {r.next && s.next && (
        <Card tone={r.next.late ? 'danger' : 'default'}>
          <SummaryList>
            <SummaryRow total label={t(r.next.late ? 'Payment overdue' : 'Next payment')} value={day(r.next.due)} />
            <SummaryRow label={t('Principal')} value={money(s.next.principal, true)} />
            <SummaryRow label={t('Interest')} value={money(s.next.interest, true)} />
            <SummaryRow total label={t('You pay')} value={money(r.next.amount, true)} />
          </SummaryList>
        </Card>
      )}
    </div>
  );
}

/** Every payment with its principal, its interest and what is left. start is the day the loan began. Green rows are paid. */
export function LoanSchedule({ loan, start, paid }: { loan: Loan; start: string; paid: number }) {
  const t = useT();
  const { rows, interest_total } = loanStatus(loan, paid);
  const month = (n: number) => formatDate(addMonths(start, n) + 'T00:00:00Z', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const cell = 'h-9 px-1 py-0 text-right whitespace-nowrap tabular-nums first:pl-3 last:pr-3';
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <SummaryList>
          <SummaryRow label={t('You borrow')} value={money(loan.balance, true)} />
          <SummaryRow label={t('Interest in total')} value={money(interest_total, true)} />
          <SummaryRow total label={t('You pay back')} value={money(loan.balance + interest_total, true)} />
        </SummaryList>
      </Card>
      <p className="text-text-2">{t('Principal lowers what you owe. Interest is the cost of borrowing.')}{paid > 0 && ' ' + t('Green means paid.')}</p>
      <Card pad="none" className="overflow-x-auto">
        <Table className="type-caption" aria-label={t('Loan schedule')}>
          <TableHeader><TableRow>{['Month', 'Pay', 'Principal', 'Interest', 'Left'].map((h, i) => <TableHead key={h} className={cn(cell, !i && 'text-left')}>{t(h)}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.n} className={cn(row.n <= paid && 'bg-primary-soft type-body-strong text-primary-text')}>
                <TableHead scope="row" className={cn(cell, 'text-left whitespace-nowrap')}>{month(row.n)}{row.n <= paid && <span className="sr-only"> ({t('Paid')})</span>}</TableHead>
                {[row.payment, row.principal, row.interest, row.left].map((n, i) => <TableCell key={i} className={cell}>{n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <p className="type-caption text-text-2">{t('All amounts are in US dollars.')}</p>
    </div>
  );
}

/** The running loan, one line for each payment. A line opens to show how it splits. */
export function LoanPayments({ loan, repayments: r, credit }: { loan: Loan; repayments: Repayments; /** Daily payments that already count for the next one. */ credit: number }) {
  const t = useT();
  const { rows } = loanStatus(loan, r.paid_count);
  const [all, setAll] = useState(false);
  const settled = r.count < loan.months && !r.next;
  const state = (n: number): [string, BadgeTone] => {
    if (n <= r.paid_count) return ['Paid', 'success'];
    const row = r.rows.find((x) => x.n === n);
    if (row?.late) return ['Overdue', 'error'];
    return n === r.paid_count + 1 && credit > 0 ? ['Partly paid', 'warning'] : ['Coming', 'neutral'];
  };
  // The paid ones of long ago stay closed, so the next payment is near the top.
  const from = all ? 0 : Math.max(0, r.paid_count - 2);
  return (
    <div className="flex flex-col gap-3">
      {from > 0 && <Button block variant="ghost" onClick={() => setAll(true)}>{t('Show {n} earlier payments', { n: from })}</Button>}
      <Card pad="none" className="divide-y divide-border">
        {rows.slice(from).map((row) => {
          const [word, tone] = state(row.n);
          const paid = row.n <= r.paid_count ? row.payment : row.n === r.paid_count + 1 ? credit : 0;
          return (
            <details key={row.n} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="type-body-strong w-6 shrink-0 tabular-nums">{row.n}</span>
                <span className="min-w-0 flex-1"><span className="type-body-medium block tabular-nums">{money(row.payment, true)}</span><span className="type-caption text-text-2">{day(r.due[row.n - 1] ?? addMonths(r.start, row.n))}</span></span>
                <StatusBadge tone={tone}>{t(word)}</StatusBadge>
                <ChevronDown aria-hidden className="size-5 shrink-0 text-text-2 group-open:rotate-180" />
              </summary>
              <SummaryList className="bg-bg px-4 py-3">
                <SummaryRow label={t('Owed before')} value={money(row.left + row.principal, true)} />
                <SummaryRow label={t('Principal')} value={money(row.principal, true)} />
                <SummaryRow label={t('Interest')} value={money(row.interest, true)} />
                <SummaryRow label={t('Paid')} value={money(paid, true)} />
                <SummaryRow label={t('Owed after')} value={money(row.left, true)} />
              </SummaryList>
            </details>
          );
        })}
      </Card>
      {settled && <Notice tone="info">{t('Finished early. No more payments.')}</Notice>}
      <p className="type-caption text-text-2">{t('All amounts are in US dollars.')}</p>
    </div>
  );
}

export function LoanDetails({ loan, lender, dealer, start, paid, first }: { /** The day the first payment was made. Before that, the day it is due. */ first?: string; loan: LoanView; lender: string; dealer: string; start: string; paid: number }) {
  const t = useT();
  const s = loanStatus(loan, paid);
  const { agreement: a } = loan;
  return (
    <div className="flex flex-col gap-4">
    <Card>
      <CardTitle>{t('How much')}</CardTitle>
      <SummaryList>
        <SummaryRow label={t('EV price')} value={money(loan.price, true)} />
        {loan.tradein_value > 0 && <SummaryRow label={t('Your old vehicle')} value={`−${money(loan.tradein_value, true)}`} />}
        {loan.cash_down > 0 && <SummaryRow label={t('Money at the start')} value={`−${money(loan.cash_down, true)}`} />}
        <SummaryRow total label={t('You borrowed')} value={money(loan.balance, true)} />
        <SummaryRow label={t('Interest in total')} value={money(s.interest_total, true)} />
        <SummaryRow label={t('You pay back')} value={money(loan.balance + s.interest_total, true)} />
      </SummaryList>
      <Separator />
      <SummaryList>
        <SummaryRow label={t('Principal paid')} value={money(s.principal_paid, true)} />
        <SummaryRow label={t('Interest paid')} value={money(s.interest_paid, true)} />
        <SummaryRow total label={t('Outstanding amount')} value={money(s.outstanding, true)} />
      </SummaryList>
    </Card>
    <Card>
      <CardTitle>{t('Your agreement')}</CardTitle>
      <SummaryList>
        <SummaryRow label={t('Lender')} value={lender} />
        <SummaryRow label={t('Dealer')} value={dealer} />
        <SummaryRow label={t('Plan')} value={`${a.product}${a.code ? ` (${a.code})` : ''}, ${t('version {n}', { n: a.version })}`} />
        <SummaryRow label={t('Interest')} value={t('{year}% a year, {month}% a month', { year: loan.fee_pct, month: loan.fee_pct / 12 })} />
        <SummaryRow label={t('Months')} value={loan.months} />
        {a.grace_days > 0 && <SummaryRow label={t('Extra days before a payment is late')} value={a.grace_days} />}
        <SummaryRow label={t('Paying everything early')} value={!a.early_allowed ? t('Not in this plan') : a.early_fee_pct ? t('Fee of {n}%', { n: a.early_fee_pct }) : t('No fee')} />
      </SummaryList>
      <Separator />
      <SummaryList>
        <SummaryRow label={t('First payment')} value={day(first ?? addMonths(start, 1))} />
        <SummaryRow label={t('Last payment')} value={day(addMonths(start, loan.months))} />
      </SummaryList>
      <p className="type-caption text-text-2">{t('A later change of the plan does not change your agreement.')}</p>
    </Card>
    </div>
  );
}
