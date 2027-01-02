import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { KM } from '@/locales/i18n.km';

export type Lang = 'en' | 'km';
type Vars = Record<string, string | number>;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    let l: Lang = 'en';
    try { if (localStorage.getItem('ev360-lang') === 'km') l = 'km'; } catch { /* Use English for this tab. */ }
    document.documentElement.lang = l;
    return l;
  });
  const setLang = useCallback((l: Lang) => {
    document.documentElement.lang = l;
    setLangState(l);
    try { localStorage.setItem('ev360-lang', l); } catch { /* Language still changes for this tab. */ }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

/**
 * t('English text', { vars }) returns the Khmer translation when Khmer is on,
 * otherwise the English text. English is the key, so a missing translation falls back to English.
 */
export function useT() {
  const { lang } = useContext(Ctx);
  return useCallback(
    (en: string, vars?: Vars) => {
      let s = lang === 'km' ? KM[en] ?? en : en;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
      return s;
    },
    [lang],
  );
}
