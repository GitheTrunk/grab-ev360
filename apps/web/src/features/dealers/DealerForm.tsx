import { useState, type FormEvent } from 'react';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { CheckboxRow } from '@/components/ui/checkbox';
import { FilterChips } from '@/components/ui/chip';
import { Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import type { DealerKind, VType } from '@ev360/contracts';

export interface NewDealer { name: string; phone: string; address: string; kind: DealerKind; types: VType[]; /** The confirmed sign-in email of the manager. Only without the demo. */ account: string }
const TYPES: { value: VType; label: string }[] = [{ value: '2W', label: 'Motorbike' }, { value: '3W', label: 'Tuk-tuk' }, { value: '4W', label: 'Car' }];
export const emailOk = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
export const PAPERS = ['Business licence', 'Tax paper', 'Bank account in the business name'];
const FIELDS = [['name', 'Business name'], ['phone', 'Phone'], ['address', 'Address']] as const;

/** Staff add a dealer or a repair shop by hand, after they check three papers. Both use the same portal. */
export function DealerForm({ busy, needsAccount, onSubmit, onCancel }: { busy?: boolean; needsAccount?: boolean; onSubmit: (dealer: NewDealer) => void; onCancel: () => void }) {
  const t = useT();
  const [d, setD] = useState<NewDealer>({ name: '', phone: '', address: '', kind: 'dealer', types: [], account: '' });
  const [papers, setPapers] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const phoneOk = /^\+?[0-9 ]{8,16}$/.test(d.phone.trim());
  const bad = (key: 'name' | 'phone' | 'address') => key === 'phone' ? !phoneOk : !d[key].trim();
  const badAccount = needsAccount && !emailOk(d.account);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (FIELDS.some(([key]) => bad(key)) || !d.types.length || badAccount || papers.length < PAPERS.length || busy) return;
    onSubmit({ ...d, name: d.name.trim(), phone: d.phone.trim(), address: d.address.trim(), account: d.account.trim() });
  };
  return (
    <form noValidate onSubmit={submit}>
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Dealer details')}</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map(([key, label]) => (
            <Field key={key} label={t(label)} error={tried && bad(key) ? t(key === 'phone' ? 'Write a phone number.' : 'Write this.') : undefined}>
              {(control) => <Input {...control} type={key === 'phone' ? 'tel' : 'text'} maxLength={120} value={d[key]} onChange={(e) => setD({ ...d, [key]: e.target.value })} />}
            </Field>
          ))}
          <Field label={t('What they do')}>
            {(control) => (
              <Select value={d.kind} onValueChange={(kind) => setD({ ...d, kind: kind as DealerKind })}>
                <SelectTrigger {...control}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="dealer">{t('Sells EVs')}</SelectItem><SelectItem value="repair">{t('Repairs EVs')}</SelectItem><SelectItem value="both">{t('Sells and repairs EVs')}</SelectItem></SelectContent>
              </Select>
            )}
          </Field>
        </div>
        <div className="flex flex-col gap-2"><p className="type-body-medium">{t('Vehicle types')}</p><FilterChips label={t('Vehicle types')} options={TYPES.map((x) => ({ ...x, label: t(x.label) }))} value={d.types} onChange={(types) => setD({ ...d, types })} />{tried && !d.types.length && <p role="alert" className="type-caption-medium text-error-text">{t('Choose one or more.')}</p>}</div>
        {needsAccount && <Field label={t('Email address of the manager')} help={t('This person must already have a confirmed sign-in email.')} error={tried && badAccount ? t('Write an email address.') : undefined}>{(control) => <Input {...control} type="email" maxLength={254} autoCapitalize="none" autoComplete="off" spellCheck={false} value={d.account} onChange={(e) => setD({ ...d, account: e.target.value })} />}</Field>}
        <fieldset>
          <legend className="type-body-strong">{t('Papers you checked')}</legend>
          {PAPERS.map((paper) => <CheckboxRow key={paper} checked={papers.includes(paper)} onChange={(on) => setPapers(on ? [...papers, paper] : papers.filter((x) => x !== paper))}>{t(paper)}</CheckboxRow>)}
          {tried && papers.length < PAPERS.length && <p role="alert" className="type-body-medium text-error-text">{t('Check all three papers first.')}</p>}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-3"><Button size="m" variant="ghost" disabled={busy} onClick={onCancel}>{t('Cancel')}</Button><Button size="m" type="submit" busy={busy}>{t('Add this dealer')}</Button></div>
      </Card>
    </form>
  );
}
