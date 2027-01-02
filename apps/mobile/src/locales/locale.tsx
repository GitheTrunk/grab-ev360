import { createContext, useContext } from 'react';
import { KM } from './i18n.km';

export type Language = 'en' | 'km';
export const Locale = createContext<{ language: Language; toggle: () => void }>({ language: 'en', toggle: () => {} });

export function useLocale() {
  const { language, toggle } = useContext(Locale);
  const t = (key: keyof typeof KM, vars: Record<string, number | string> = {}) => {
    const message = language === 'km' ? KM[key] : key;
    return message.replace(/\{(\w+)\}/g, (_, name) => String(vars[name]));
  };
  const date = (value: string, time = false) => {
    const instant = new Date(value);
    const fields: Intl.DateTimeFormatOptions = time
      ? { hour: '2-digit', minute: '2-digit' }
      : { timeZone: 'UTC' };
    return instant.toLocaleString(language === 'km' ? 'km-KH' : 'en-GB', {
      ...fields, day: 'numeric', month: 'short', year: 'numeric',
    });
  };
  return { t, date, language, toggle };
}
