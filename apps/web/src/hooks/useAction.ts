import { useCallback, useRef, useState } from 'react';
import { alert } from '@/components/ui/alert';

/** Runs one action at a time. When it fails, the alert says why. explain can put the message of the API in other words. */
export function useAction(explain?: (message: string) => string) {
  const pending = useRef(false);
  const words = useRef(explain);
  words.current = explain;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      const { message } = e as Error;
      setError(message);
      alert.error(words.current?.(message) ?? message);
      return undefined;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
