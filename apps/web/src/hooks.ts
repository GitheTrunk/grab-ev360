import { useCallback, useEffect, useRef, useState } from 'react';
import { NoSession } from './api';

/**
 * Loads data and refreshes it every few seconds, so a change made in one role
 * (for example a dealer offer) shows up in the other roles without a reload.
 */
export function useLive<T>(load: () => Promise<T>, deps: unknown[] = [], everyMs = 2500) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lost, setLost] = useState(false); // the driver's session is gone
  const loadRef = useRef(load);
  loadRef.current = load;

  const refresh = useCallback(async () => {
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (e) {
      if (e instanceof NoSession) setLost(true);
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    setData(null);
    refresh();
    const t = setInterval(() => document.visibilityState === 'visible' && refresh(), everyMs);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, error, lost, refresh };
}

/** Runs an action, shows its error, and blocks double clicks while it runs. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof NoSession) setLost(true);
      setError((e as Error).message);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, lost, run, setError };
}
