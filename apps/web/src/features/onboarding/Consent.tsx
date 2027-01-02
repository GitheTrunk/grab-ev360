import { type HostHome } from '@/api';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useAction } from '@/hooks/useAction';
import { enter } from '@/features/onboarding/enter';

/** Asked once, by the driver app, before EV360 sees anything. */
export function Consent({ h, onClose, onDone }: { h: HostHome; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const act = useAction();
  const items: [string, string][] = [
    [t('Your name and months driving'), `${h.driver.name} · ${t('{n} months', { n: h.driver.months_driving })}`],
    [t('Your vehicle'), `${h.driver.old_vehicle} · ${h.driver.old_year}`],
    [t('Trips and distance per day'), h.total.days ? t('Your last {n} working days', { n: h.total.days }) : t('No trips recorded yet.')],
    [t('Earnings and loan repayments per day'), t('Used only to keep your plan within a safe limit')],
  ];
  return (
    <Dialog open onOpenChange={() => { if (!act.busy) onClose(); }}>
      <DialogContent closable={false}>
        <DialogTitle className="pr-0">{t('Share your data with EV360?')}</DialogTitle>
        <DialogDescription>{t('So you do not have to type it again. Log out to stop sharing.')}</DialogDescription>
        <CheckList items={items.map(([what, detail]) => ({ text: <><span className="type-body-strong block">{what}</span><span className="block text-text-2">{detail}</span></> }))} />
        <p className="type-caption text-text-2">{t('Not shared: your phone number, passengers or where you are. Until you accept an offer, dealers see only the vehicle you trade in, any loan on it, and your safe limit.')}</p>
        <div className="flex flex-col gap-2">
          <Button block busy={act.busy} onClick={async () => { if (await act.run(async () => { await enter(h.driver.id); return true; })) onDone(); }}>{t('Allow and open')}</Button>
          <Button block variant="ghost" disabled={act.busy} onClick={onClose}>{t('Not now')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
