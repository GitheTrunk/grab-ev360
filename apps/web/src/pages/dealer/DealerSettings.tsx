import { useState, type FormEvent } from 'react';
import { api, recordDate, type DealerDesk, type DealerKind, type DealerRole } from '@/api';
import { useT } from '@/app/providers/Language';
import { Clock } from '@/assets/icons';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { AccountCard } from '@/components/common/SettingsParts';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/field';
import { alert } from '@/components/ui/alert';
import { permissions, roleLabel } from '@/features/dealers/DealerRole';
import { DashboardSettings, PARTS } from '@/features/settings/DashboardSettings';
import { useAction } from '@/hooks/useAction';

const KIND: Record<DealerKind, string> = { dealer: 'Sells EVs', repair: 'Repairs EVs', both: 'Sells and repairs EVs' };

/** Figma "Settings": the business, the open times and the account. Staff checked the name, so only staff change it. */
export function DealerSettings({ sells, desk, role, canManage, onDone, onTimes, onLogOut }: { /** A repair shop has a short overview without parts to choose. */ sells: boolean; desk: DealerDesk; role: DealerRole; canManage: boolean; onDone: (desk: DealerDesk) => void; onTimes: () => void; onLogOut: () => void }) {
  const t = useT();
  const act = useAction();
  const { place } = desk;
  const [phone, setPhone] = useState(place.phone ?? '');
  const [address, setAddress] = useState(place.address);
  const [tried, setTried] = useState(false);
  const phoneOk = /^\+?[0-9 ]{8,16}$/.test(phone.trim());
  const same = phone.trim() === (place.phone ?? '') && address.trim() === place.address;
  const free = desk.times.filter((x) => !x.booked && Date.parse(x.at) > Date.now()).length;
  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (!phoneOk || !address.trim()) return;
    const next = await act.run(() => api.saveContact({ phone: phone.trim(), address: address.trim() }));
    if (next) { onDone(next); alert.success(t('Your changes are saved.')); }
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <form noValidate onSubmit={(event) => void submit(event)}>
          <Card pad="wide">
            <CardTitle className="type-h2">{t('Business information')}</CardTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Business name')}>{(control) => <Input {...control} disabled value={place.name} />}</Field>
              <Field label={t('What they do')}>{(control) => <Input {...control} disabled value={t(KIND[place.kind])} />}</Field>
            </div>
            <p className="type-caption text-text-2">{t('EV360 staff checked your name and papers. Ask them if something is wrong.')}{place.papers_checked_at && ` ${t('Papers checked')}: ${recordDate(place.papers_checked_at)}.`}</p>
            <Field label={t('Phone')} help={t('Drivers can call this number.')} error={tried && !phoneOk ? t('Write a phone number.') : undefined}>{(control) => <Input {...control} type="tel" maxLength={16} disabled={!canManage} value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
            <Field label={t('Address')} help={t('Drivers come here for the vehicle check and the pickup.')} error={tried && !address.trim() ? t('Write this.') : undefined}>{(control) => <Textarea {...control} maxLength={120} disabled={!canManage} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
            {canManage && <div className="flex justify-end"><Button size="m" type="submit" busy={act.busy} disabled={same}>{t('Save the changes')}</Button></div>}
          </Card>
        </form>
        <LinkList><LinkRow icon={Clock} title={t('Open times')} detail={t('{n} free times that drivers can book', { n: free })} onClick={onTimes} /></LinkList>
        <DashboardSettings role="dealer" parts={sells ? PARTS.dealer : undefined} />
      </div>
      <AccountCard facts={[[t('Role'), t(roleLabel[role])], [t('Dealer code'), place.id]]} note={t(permissions[role])} onLogOut={onLogOut} />
    </div>
  );
}
