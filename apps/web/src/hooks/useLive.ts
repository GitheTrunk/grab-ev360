import { useCallback, useEffect, useRef, useState } from 'react';

/** Cache the last good response per mounted view. A mutation supersedes any older read. */
export function useLive<T>(load: (signal: AbortSignal) => Promise<T>, everyMs = 5000, key = '') {
  const [snapshot, setSnapshot] = useState<{ key: string; data: T }>();
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const loader = useRef(load);

  useEffect(() => { loader.current = load; }, [load]);

  const setData = useCallback((data: T) => {
    pending.current?.abort();
    pending.current = null;
    setSnapshot({ key, data });
    setError(null);
  }, [key]);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    try {
      const next = await loader.current(request.signal);
      if (request.signal.aborted) return;
      setSnapshot({ key, data: next });
      setError(null);
    } catch (e) {
      if (request.signal.aborted) return;
      setError((e as Error).message);
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, [key]);

  useEffect(() => {
    setError(null);
    const readVisible = () => {
      if (!document.hidden && navigator.onLine) void refresh();
    };
    // StrictMode runs setup twice in development. Defer the first request until after cleanup.
    const first = window.setTimeout(refresh, 0);
    const timer = everyMs ? window.setInterval(readVisible, everyMs) : undefined;
    window.addEventListener('online', readVisible);
    if (everyMs) document.addEventListener('visibilitychange', readVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      pending.current?.abort();
      pending.current = null;
      window.removeEventListener('online', readVisible);
      document.removeEventListener('visibilitychange', readVisible);
    };
  }, [everyMs, refresh]);

  return { data: snapshot?.key === key ? snapshot.data : null, setData, error, refresh };
}
