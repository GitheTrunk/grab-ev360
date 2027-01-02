import { useState } from 'react';
import { ArrowRight } from '@/assets/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, type HostHome } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert, ConfirmDialog } from '@/components/ui/alert';
import { LanguageToggle } from '@/components/ui/language-switch';
import { Notice } from '@/components/ui/notice';
import { Button } from '@/components/ui/button';
import { Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { LoadState } from '@/components/ui/LoadState';
import { Consent } from '@/features/onboarding/Consent';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { session, useDriverSession } from '@/host/bridge';

function Home({ h, error, become }: { h: HostHome; error: string | null; become: (id: string) => void }) {
  const t = useT();
  const go = useNavigate();
  const all = useLive(api.hostDrivers, 60_000);
  const [asking, setAsking] = useState(false);
  const [restart, setRestart] = useState(false);
  const act = useAction();
  const shared = useDriverSession() && session.driver() === h.driver.id;
  const { driver } = h;
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-surface">
      <main className="flex flex-1 flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3"><h1 className="type-h1">{t('Team tools')}</h1><LanguageToggle /></div>
        <p className="text-text-2">{t('For the team, on this computer only. Drivers never see this page.')}</p>
        {error && <Notice tone="error">{t(error)}</Notice>}
        <Field label={t('Test driver')}>
          {(control) => (
            <Select value={driver.id} onValueChange={become}>
              <SelectTrigger {...control}><SelectValue /></SelectTrigger>
              <SelectContent>{(all.data ?? [driver]).map((d) => <SelectItem key={d.id} value={d.id}>{d.name}, {d.old_vehicle}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </Field>
        <Button onClick={() => (shared ? go('/driver') : setAsking(true))}>{t('Open the driver app')}</Button>
        {shared && h.ev360.stage === 'completed' && <Button variant="secondary" busy={act.busy} onClick={() => void act.run(() => api.sampleDay()).then((done) => { if (done) alert.success('One working day is added'); })}>{t('Add one working day')}</Button>}
        {driver.id.startsWith('drv_test_') && h.ev360.stage !== 'new' && <Button variant="secondary" onClick={() => setRestart(true)}>{t('Start again')}</Button>}
        <div className="grid grid-cols-2 gap-2">{([['/dealer', 'EV dealer'], ['/admin', 'Admin']] as const).map(([to, label]) => <Button key={to} size="m" asChild variant="secondary"><a href={to} target="_blank" rel="noopener">{t(label)}<ArrowRight aria-hidden /></a></Button>)}</div>
      </main>
      <ConfirmDialog open={restart} onOpenChange={setRestart} danger busy={act.busy} title={t('Start this driver again?')} text={t('This removes the trade-in, the loan and the payments of {name}. Only test data.', { name: driver.name })} confirm={t('Start again')} onConfirm={async () => { if (await act.run(() => api.hostRestart(driver.id))) { setRestart(false); session.end(); alert.success('The driver starts from the beginning'); } }} />
      {asking && <Consent h={h} onClose={() => setAsking(false)} onDone={() => go('/driver')} />}
    </div>
  );
}

/** Picks an invented driver, opens the app as that driver, and sets the test data back. Only the local server has these routes. */
export default function HostApp() {
  const [params, setParams] = useSearchParams();
  const id = params.get('as') ?? session.driver() ?? 'drv_test_dara';
  const live = useLive((signal) => api.hostHome(id, signal), 2500, id);
  if (!live.data) return <LoadState error={live.error} retry={live.refresh} />;
  return <Home key={id} h={live.data} error={live.error} become={(next) => { session.end(); setParams({ as: next }, { replace: true }); }} />;
}
