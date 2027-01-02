import type { AdminAccount, AdminView } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { AccountCard } from '@/components/common/SettingsParts';
import { Card, CardTitle } from '@/components/ui/card';
import { EnergyPrices } from '@/features/admin/EnergyPrices';
import { DashboardSettings, PARTS } from '@/features/settings/DashboardSettings';
import { PLAN_RULES } from '@/features/plans/rules';

/** The account of this staff member, and the rules the system checks by itself. The rules change only in code, after a decision of the team. */
export function AdminSettings({ account, view, onDone, onLogOut }: { account: AdminAccount | null; view: AdminView; onDone: (view: AdminView) => void; onLogOut: () => void }) {
  const t = useT();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
      <DashboardSettings role="admin" parts={PARTS.admin} />
      <EnergyPrices energy={view.energy} onDone={onDone} />
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Rules for every repayment plan')}</CardTitle>
        <p className="type-body text-text-2">{t('The system checks these rules. Nobody can approve a plan that breaks one.')}</p>
        <CheckList items={PLAN_RULES.map((text) => ({ text: t(text) }))} />
      </Card>
      </div>
      <AccountCard facts={[...(account?.name ? [[t('Name'), account.name] as [string, string]] : []), [t('Email address'), account?.email ?? '–'], [t('Role'), t('Admin')]]} note={t('Only the project owner can make or remove an admin account.')} onLogOut={onLogOut} />
    </div>
  );
}
