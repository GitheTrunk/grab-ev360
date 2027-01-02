import { LogOut } from '@/assets/icons';
import { useLang, useT, type Lang } from '@/app/providers/Language';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/field';
import { LanguageName } from '@/components/ui/language-switch';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';

/** The Figma "Account" card on both settings pages: who is signed in, the language and the way out. */
export function AccountCard({ facts, note, onLogOut }: { facts: [string, string][]; note?: string; onLogOut: () => void }) {
  const t = useT();
  const { lang, setLang } = useLang();
  return (
    <Card pad="wide">
      <CardTitle className="type-h2">{t('Account')}</CardTitle>
      <SummaryList>{facts.map(([label, value]) => <SummaryRow key={label} label={label} value={<span className="wrap-anywhere">{value}</span>} />)}</SummaryList>
      {note && <p className="type-caption text-text-2">{note}</p>}
      <Field label={t('Language')}>
        {(control) => (
          <Select value={lang} onValueChange={(next) => setLang(next as Lang)}>
            <SelectTrigger {...control}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="km"><LanguageName lang="km" /></SelectItem><SelectItem value="en"><LanguageName lang="en" /></SelectItem></SelectContent>
          </Select>
        )}
      </Field>
      <Button block size="m" variant="secondary" onClick={onLogOut}><LogOut aria-hidden />{t('Log out')}</Button>
    </Card>
  );
}
