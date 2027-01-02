// The driver's own page: who they are, what EV360 knows, the language and the way out.
import { useState } from 'react';
import { WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { Banknote, FileText, Gift, KeyRound, LogOut } from '@/assets/icons';
import { api, money } from '@/api';
import { useT } from '@/app/providers/Language';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { ConfirmDialog } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { LanguageToggle } from '@/components/ui/language-switch';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { session } from '@/host/bridge';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

export function MePage({ v, go, error }: DriverPageProps) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  const { driver, usage } = v;
  const start = driver.stage === 'new';
  const done = driver.stage === 'completed';
  return (
    <DriverPage title={t('Me')} error={error}>
      <div className="flex items-center gap-3">
        <span aria-hidden className="type-h1 grid size-14 shrink-0 place-items-center rounded-full bg-mint text-forest">{driver.name.trim().charAt(0)}</span>
        <div className="min-w-0"><h2 className="type-h1 wrap-anywhere">{driver.name}</h2><p className="text-text-2">{done ? v.accepted!.ev_model : `${driver.old_vehicle}, ${driver.old_year}`}</p></div>
      </div>
      <LinkList>
        {start && <LinkRow icon={Banknote} title={t('My loans and vehicle')} detail={t('Only if you owe money or keep this vehicle')} onClick={() => go('details')} />}
        {done ? <LinkRow icon={FileText} title={t('Loan details')} detail={t('Dealer, interest and dates')} onClick={() => go('info')} />
          : <LinkRow icon={KeyRound} title={t('Free trial')} detail={start || driver.stage === 'requested' ? t('Before you decide') : undefined} onClick={() => go('trial')} />}
        <LinkRow icon={Gift} title={t('Invite a driver')} detail={t('You both get coins')} onClick={() => go('invite')} />
      </LinkList>
      <Card>
        <CardTitle>{t('What EV360 knows about you')}</CardTitle>
        <SummaryList>
          <SummaryRow label={t('Earnings a month')} value={money(driver.earn_day * WORK_DAYS_PER_MONTH, true)} />
          {usage && <SummaryRow label={t('Distance a day')} value={t('{n} km', { n: usage.km_day })} />}
          <SummaryRow label={t('Months of driving')} value={driver.months_driving} />
          {driver.debt_day + driver.other_debt_day > 0 && <SummaryRow label={t('Loans you already pay, a month')} value={money((driver.debt_day + driver.other_debt_day) * WORK_DAYS_PER_MONTH, true)} />}
        </SummaryList>
        <p className="type-caption text-text-2">{t('Dealers never see your earnings. They get your name only after you accept their offer.')}</p>
      </Card>
      <Card className="flex-row items-center justify-between">
        <CardTitle>{t('Language')}</CardTitle>
        <LanguageToggle />
      </Card>
      <Button block variant="secondary" onClick={() => setLeaving(true)}><LogOut aria-hidden />{t('Log out')}</Button>
      <p className="text-center type-caption text-text-2">{t('Not an official Grab product.')}</p>
      <ConfirmDialog open={leaving} onOpenChange={setLeaving} title={t('Log out of EV360?')} text={t('Your trade-in and your loan stay as they are. You can sign in again at any time.')} confirm={t('Log out')} cancel={t('Stay signed in')} onConfirm={() => { void api.signOut('driver').catch(() => undefined); session.end(); }} />
    </DriverPage>
  );
}
