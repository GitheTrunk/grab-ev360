// What a dealer or staff member chose for the website. It stays in this browser. Other people keep their own.
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { WorkRole } from '@ev360/contracts';

export type Theme = 'light' | 'dark';
/** There is no "never": a computer that somebody left open must close by itself. */
export const SIGN_OUT_MINUTES = [5, 10, 15, 30] as const;
export const UPDATE_SECONDS = [5, 15, 60] as const;
export interface Preferences {
  /** Log out after this many minutes without use. */
  minutes: number;
  /** How often the pages read new data. */
  seconds: number;
  /** Parts of the overview that this person does not want to see. */
  hidden: string[];
}
export const STANDARD: Preferences = { minutes: 10, seconds: 5, hidden: [] };

const THEME = 'ev360-theme';
const key = (role: WorkRole) => 'ev360-settings-' + role;
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
// Another tab of the same browser changed something.
window.addEventListener('storage', (event) => { if (event.key?.startsWith('ev360-')) { memory.delete(event.key); tell(); } });

export function readLocal(name: string) {
  const kept = memory.get(name);
  if (kept !== undefined) return kept;
  try { return localStorage.getItem(name); } catch { return null; }
}
export function writeLocal(name: string, value: string) {
  memory.set(name, value);
  try { localStorage.setItem(name, value); } catch { /* It still works until this tab closes. */ }
}

/** Anything strange in the browser's storage becomes the standard value. */
function parse(text: string | null): Preferences {
  try {
    const x = JSON.parse(text ?? '{}') as Partial<Preferences>;
    return {
      minutes: SIGN_OUT_MINUTES.find((n) => n === x.minutes) ?? STANDARD.minutes,
      seconds: UPDATE_SECONDS.find((n) => n === x.seconds) ?? STANDARD.seconds,
      hidden: Array.isArray(x.hidden) ? x.hidden.filter((name) => typeof name === 'string') : [],
    };
  } catch { return STANDARD; }
}
export const preferences = (role: WorkRole) => parse(readLocal(key(role)));
export function usePreferences(role: WorkRole) {
  const text = useSyncExternalStore(subscribe, () => readLocal(key(role)));
  const value = parse(text);
  const set = (change: Partial<Preferences>) => { writeLocal(key(role), JSON.stringify({ ...preferences(role), ...change })); tell(); };
  return [value, set] as const;
}

const readTheme = (): Theme => (readLocal(THEME) === 'dark' ? 'dark' : 'light');
export const useTheme = () => useSyncExternalStore(subscribe, readTheme);
/** Only the dealer and staff websites have dark mode. The driver pages stay light. */
export function showTheme(path: string) {
  document.documentElement.dataset.theme = /^\/(dealer|admin|staff)(\/|$)/.test(path) ? readTheme() : 'light';
}
/** from: the middle of the switch, where the new colors start. */
export function setTheme(theme: Theme, from?: { x: number; y: number }) {
  const change = () => { writeLocal(THEME, theme); flushSync(tell); showTheme(location.pathname); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!from || still || !document.startViewTransition) return change();
  const far = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
  const circle = (r: number) => `circle(${r}px at ${from.x}px ${from.y}px)`;
  void document.startViewTransition(change).ready.then(() => {
    document.documentElement.animate({ clipPath: [circle(0), circle(far)] }, { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' });
  }, () => { /* A second tap cancels the first animation. The colors are right anyway. */ });
}
