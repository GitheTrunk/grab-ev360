import { BadgeCheck, Banknote, History, LayoutDashboard, ReceiptText, Settings, Store, Users as UsersIcon } from '@/assets/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, type AdminView } from '@/api';
import { useT } from '@/app/providers/Language';
import { PortalShell } from '@/components/common/PortalShell';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/LoadState';
import { Notice } from '@/components/ui/notice';
import { alert } from '@/components/ui/alert';
import { AuditLog } from '@/features/admin/AuditLog';
import { Users } from '@/features/admin/Users';
import { Dealers } from '@/features/dealers/Dealers';
import { PlanList } from '@/features/plans/PlanList';
import { PlanReview } from '@/features/plans/PlanReview';
import { planItem } from '@/features/plans/rules';
import { ProductEditor } from '@/features/products/ProductEditor';
import { ProductList } from '@/features/products/ProductList';
import { Loans } from '@/features/reports/Loans';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { signOut } from '@/features/auth/AutoSignOut';
import { usePreferences } from '@/services/preferences';
import { AdminOverview } from './AdminOverview';
import { AdminSettings } from './AdminSettings';

const PAGES = ['overview', 'products', 'approvals', 'loans', 'dealers', 'accounts', 'activity', 'settings'] as const;
export type AdminPage = (typeof PAGES)[number];
const isPage = (x?: string | null): x is AdminPage => PAGES.some((page) => page === x);
const link = (page: AdminPage, id?: string) => `/admin/${page}${id ? '/' + encodeURIComponent(id) : ''}`;

/** The staff side: approve repayment plans, add dealers, and look after the accounts. Each page has its own address. */
export default function AdminDashboard() {
  const t = useT();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [prefs] = usePreferences('admin');
  const live = useLive(api.admin, prefs.seconds * 1000);
  const account = useLive(api.adminAccount, 0);
  const act = useAction();
  const view = live.data;
  const [, , page, id] = pathname.split('/');
  if (!isPage(page)) {
    // Links from before, such as /admin?page=dealers&open=new.
    const old = new URLSearchParams(search);
    const to = old.get('page');
    return <Navigate to={isPage(to) ? link(to, old.get('open') ?? undefined) : link('overview')} replace />;
  }
  if (!view) return <LoadState error={live.error} retry={live.refresh} />;

  const go = (next: AdminPage, open?: string) => { void navigate(link(next, open)); window.scrollTo(0, 0); };
  // Waiting plans first.
  const plans = view.products.map(planItem).sort((a, b) => Number(b.status === 'waiting') - Number(a.status === 'waiting'));
  const waiting = plans.filter((p) => p.status === 'waiting');
  const open = id && decodeURIComponent(id);
  const plan = page === 'approvals' ? plans.find((p) => p.id === open) : undefined;
  const product = page === 'products' ? view.products.find((p) => p.id === open) : undefined;
  const adding = page === 'dealers' && open === 'new';
  const making = page === 'products' && open === 'new';
  const inside = plan ?? product ?? (adding || making);
  if (open && !inside) return <Navigate to={link(page)} replace />;
  const answer = async (send: () => Promise<AdminView>, message: string) => { const next = await act.run(send); if (next) { live.setData(next); go('approvals'); alert.success(message); } };

  const logOut = () => { signOut('admin'); void navigate('/admin', { replace: true }); };
  const todos = waiting.map((p) => ({ id: p.id, icon: BadgeCheck, title: p.name, text: t('{dealer} sent a plan to approve', { dealer: p.dealer }), onOpen: () => go('approvals', p.id) }));

  const nav = [
    { key: 'overview' as AdminPage, label: t('Overview'), icon: LayoutDashboard },
    { key: 'products' as AdminPage, label: t('Repayment products'), icon: Banknote },
    { key: 'approvals' as AdminPage, label: t('Approvals'), icon: BadgeCheck, count: waiting.length },
    { key: 'loans' as AdminPage, label: t('Loans'), icon: ReceiptText },
    { key: 'dealers' as AdminPage, label: t('EV dealers'), icon: Store },
    { key: 'accounts' as AdminPage, label: t('Accounts'), icon: UsersIcon },
    { key: 'activity' as AdminPage, label: t('Activity'), icon: History },
    { key: 'settings' as AdminPage, label: t('Settings'), icon: Settings },
  ].map((item) => ({ ...item, to: link(item.key) }));
  const TEXT: Partial<Record<AdminPage, string>> = {
    products: 'The plans drivers can pay with. Test a product before you switch it on. All terms are examples until a finance partner agrees.',
    loans: 'Where every loan stands today. Dealers and drivers record the payments.',
    approvals: 'EV dealers make the repayment plans. You only approve them or send them back.',
    dealers: 'You add each dealer by hand after you check the papers. Repair shops use the same portal.',
    accounts: 'Every driver, dealer and admin who can sign in. Check who is asking before you change an account.',
    settings: 'Your safety, your dashboard, and the numbers that count for everyone.',
    activity: 'What people did in EV360, newest first. Open a line for the original record.',
  };
  const { name, email } = account.data ?? { name: null, email: null };
  return (
    <PortalShell
      portal={t('Staff portal')}
      who={name ?? email ?? t('EV360 staff')}
      role={name ? email ?? t('Admin') : t('Admin')}
      nav={nav}
      active={page}
      onNavigate={() => window.scrollTo(0, 0)}
      title={plan ? plan.name : product ? product.name : making ? t('New repayment product') : adding ? t('Add a dealer') : nav.find((n) => n.key === page)!.label}
      onBack={inside ? () => go(page) : undefined}
      text={page === 'overview' ? t('New data every {n} seconds.', { n: prefs.seconds }) : inside || !TEXT[page] ? undefined : t(TEXT[page])}
      action={page === 'products' && !inside ? <Button size="m" onClick={() => go('products', 'new')}>{t('New product')}</Button> : page === 'dealers' && !adding ? <Button size="m" onClick={() => go('dealers', 'new')}>{t('Add a dealer')}</Button> : undefined}
      alerts={todos}
      onLogOut={logOut}
    >
      {live.error && <Notice tone="error">{t(live.error)}</Notice>}
      {page === 'overview' && <AdminOverview hidden={prefs.hidden} view={view} todos={todos} go={go} />}
      {page === 'settings' && <AdminSettings account={account.data} view={view} onDone={live.setData} onLogOut={logOut} />}
      {page === 'products' && (product || making
        ? <ProductEditor key={product ? `${product.id}@${product.version}` : 'new'} product={product} dealers={view.dealers} onDone={live.setData} onLeave={() => go('products')} />
        : <ProductList products={view.products} onOpen={(p) => go('products', p.id)} />)}
      {page === 'loans' && <Loans />}
      {page === 'approvals' && (plan
        ? <PlanReview key={plan.id} plan={plan} busy={act.busy}
            onApprove={() => void answer(() => api.approvePlan(plan.id), t('{plan} is approved. Drivers can see it now.', { plan: plan.name }))}
            onSendBack={(note) => void answer(() => api.sendBackPlan(plan.id, note), t('Sent back to {dealer}.', { dealer: plan.dealer }))} />
        : <PlanList plans={plans} onOpen={(p) => go('approvals', p.id)} />)}
      {page === 'dealers' && <Dealers dealers={view.dealers} adding={adding} onAdded={() => go('dealers')} onDone={live.setData} />}
      {page === 'accounts' && <Users users={view.users} onDone={live.setData} />}
      {page === 'activity' && <AuditLog events={view.events} />}
    </PortalShell>
  );
}
