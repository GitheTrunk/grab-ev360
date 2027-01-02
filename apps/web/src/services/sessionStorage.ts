import { useSyncExternalStore } from 'react';

// Closing the tab signs out on a shared computer. Storage may be disabled by the browser.
const memory = new Map<string, string | null>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSessionValue(key: string) {
  return useSyncExternalStore(subscribe, () => readSession(key));
}

export function readSession(key: string) {
  if (memory.has(key)) return memory.get(key) ?? null;
  try { return sessionStorage.getItem(key); } catch { return null; }
}

export function writeSession(key: string, token: string | null) {
  memory.set(key, token);
  try {
    if (token) sessionStorage.setItem(key, token);
    else sessionStorage.removeItem(key);
  } catch { /* Use the in-memory session for this tab. */ }
  listeners.forEach(listener => listener());
}
