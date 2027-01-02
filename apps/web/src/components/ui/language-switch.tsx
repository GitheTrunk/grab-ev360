import { DropdownMenu } from 'radix-ui';
import { Check, ChevronDown } from '@/assets/icons';
import { useLang, useT, type Lang } from '@/app/providers/Language';
import { flags } from '@/assets/flags';
import { Menu, MenuContent, MenuTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/utils';

const NAMES: Record<Lang, string> = { km: 'ខ្មែរ', en: 'English' };
const LANGS: Lang[] = ['km', 'en'];

/** A flag and the name of the language, in that language. */
export function LanguageName({ lang, className }: { lang: Lang; className?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <img src={flags[lang].wide} alt="" className="h-4.5 w-6 shrink-0 rounded-xs border border-border object-cover" />
      <span lang={lang} className={cn('whitespace-nowrap', className)}>{NAMES[lang]}</span>
    </span>
  );
}

/** The driver app: a switch with the flag of the language that is on. */
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  const km = lang === 'km';
  const side = (on: boolean) => cn('type-caption-strong', !on && 'opacity-70');
  return (
    <button type="button" role="switch" aria-checked={km} aria-label="English / ខ្មែរ" data-slot="language-toggle" onClick={() => setLang(km ? 'en' : 'km')}
      className={cn('inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full text-text', className)}>
      <span aria-hidden lang="en" className={side(!km)}>EN</span>
      <span aria-hidden className="flex h-8 w-14 items-center rounded-full border border-border-strong bg-bg p-0.5 inset-shadow-sm">
        <img src={flags[lang].round} alt="" className={cn('size-6.5 rounded-full shadow-sm motion-safe:transition-transform', km && 'translate-x-6')} />
      </span>
      <span aria-hidden lang="en" className={side(km)}>KH</span>
    </button>
  );
}

/** The dealer and staff websites: a list that opens, Khmer and English. compact: on a phone only the flag shows. */
export function LanguageMenu({ compact, className }: { compact?: boolean; className?: string }) {
  const t = useT();
  const { lang, setLang } = useLang();
  return (
    <Menu>
      <MenuTrigger data-slot="language-menu" aria-label={`${t('Language')}: ${NAMES[lang]}`}
        className={cn('group type-body-medium flex h-11 shrink-0 items-center gap-2.5 rounded-field border border-border-strong bg-surface px-3 text-text hover:bg-bg data-[state=open]:border-primary-text', compact && 'max-md:gap-1.5 max-md:px-2', className)}>
        <LanguageName lang={lang} className={compact ? 'max-md:sr-only' : undefined} />
        <ChevronDown aria-hidden className="size-4.5 shrink-0 text-text-2 group-data-[state=open]:rotate-180 motion-safe:transition-transform" />
      </MenuTrigger>
      <MenuContent className="w-48 min-w-(--radix-dropdown-menu-trigger-width)">
        <DropdownMenu.RadioGroup value={lang} onValueChange={(next) => setLang(next as Lang)} className="flex flex-col gap-1.5">
          {LANGS.map((x) => (
            <DropdownMenu.RadioItem key={x} value={x} className="type-body-medium flex min-h-12 cursor-pointer items-center justify-between rounded-field border border-border px-3 outline-none data-highlighted:bg-bg data-[state=checked]:border-primary-text data-[state=checked]:bg-primary-soft data-[state=checked]:text-primary-text">
              <LanguageName lang={x} />
              <DropdownMenu.ItemIndicator><Check aria-hidden className="size-4.5" /></DropdownMenu.ItemIndicator>
            </DropdownMenu.RadioItem>
          ))}
        </DropdownMenu.RadioGroup>
      </MenuContent>
    </Menu>
  );
}
