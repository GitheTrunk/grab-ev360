// Sessions of dealers and staff. Drivers have none here: they come in through the driver app (host/bridge.ts).
// Kept per browser tab, so closing the tab signs out on a shared computer.
import { useSyncExternalStore } from 'react';

export type WorkRole = 'dealer' | 'staff';

const key = (role: WorkRole) => `ev360-${role}`;
const memory = new Map<WorkRole, string>(); // when the browser blocks storage
const listeners = new Set<() => void>();

export const work = {
  token(role: WorkRole) {
    try { return sessionStorage.getItem(key(role)) ?? memory.get(role) ?? null; } catch { return memory.get(role) ?? null; }
  },
  set(role: WorkRole, token: string | null) {
    if (token) memory.set(role, token);
    else memory.delete(role);
    try {
      if (token) sessionStorage.setItem(key(role), token);
      else sessionStorage.removeItem(key(role));
    } catch { /* kept in memory */ }
    listeners.forEach((l) => l());
  },
};

export const useWorkToken = (role: WorkRole) =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => work.token(role));
