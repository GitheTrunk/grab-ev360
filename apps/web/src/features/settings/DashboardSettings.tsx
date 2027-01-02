import { useId, type ReactNode } from 'react';
import { useT } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { ThemeSwitch } from '@/components/ui/theme-switch';
import { Toggle } from '@/components/ui/toggle';
import { SIGN_OUT_MINUTES, STANDARD, UPDATE_SECONDS, usePreferences } from '@/services/preferences';
import type { WorkRole } from '@/work';

/** The parts of each overview that can be switched off, in the order of the page. */
export const PARTS = {
  admin: { numbers: 'The numbers', todo: 'To do', activity: 'Latest activity', reports: 'Reports', requests: 'Latest trade-ins' },
  dealer: { numbers: 'The numbers', requests: 'Trade-in offers', payments: 'Latest payments', todo: 'To do' },
} as const;

function Line({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="flex min-h-12 items-center justify-between gap-4"><span id={id} className="type-body-medium min-w-0">{label}</span>{children(id)}</div>;
}

/** What each dealer or staff member sets for the own website: safety, colors, and what the overview shows. */
export function DashboardSettings({ role, parts }: { role: WorkRole; /** Leave it out when the overview has no parts to choose. */ parts?: Record<string, string> }) {
  const t = useT();
  const [prefs, set] = usePreferences(role);
  const standard = prefs.minutes === STANDARD.minutes && prefs.seconds === STANDARD.seconds && !prefs.hidden.length;
  return (
    <>
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Safety')}</CardTitle>
        <Field label={t('Log out when nobody uses the page')} help={t('You get a question one minute before. This protects the account when you leave the computer.')}>
          {(control) => (
            <Select value={String(prefs.minutes)} onValueChange={(next) => set({ minutes: Number(next) })}>
              <SelectTrigger {...control}><SelectValue /></SelectTrigger>
              <SelectContent>{SIGN_OUT_MINUTES.map((n) => <SelectItem key={n} value={String(n)}>{t('After {n} minutes', { n })}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </Field>
      </Card>
      <Card pad="wide">
        <CardTitle className="type-h2">{t('Your dashboard')}</CardTitle>
        <Line label={t('Dark mode')}>{() => <ThemeSwitch />}</Line>
        <Field label={t('Read new data')}>
          {(control) => (
            <Select value={String(prefs.seconds)} onValueChange={(next) => set({ seconds: Number(next) })}>
              <SelectTrigger {...control}><SelectValue /></SelectTrigger>
              <SelectContent>{UPDATE_SECONDS.map((n) => <SelectItem key={n} value={String(n)}>{t('Every {n} seconds', { n })}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </Field>
        {parts && (
          <div className="flex flex-col">
            <h3 className="type-h3">{t('Show on the overview')}</h3>
            <div className="divide-y divide-border">
              {Object.entries(parts).map(([name, label]) => (
                <Line key={name} label={t(label)}>{(id) => <Toggle aria-labelledby={id} checked={!prefs.hidden.includes(name)} onCheckedChange={(on) => set({ hidden: on ? prefs.hidden.filter((x) => x !== name) : [...prefs.hidden, name] })} />}</Line>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="type-caption min-w-0 flex-1 basis-60 text-text-2">{t('Saved at once, in this browser. Other people keep their own settings.')}</p>
          <Button size="m" variant="secondary" disabled={standard} onClick={() => set(STANDARD)}>{t('Back to standard')}</Button>
        </div>
      </Card>
    </>
  );
}
