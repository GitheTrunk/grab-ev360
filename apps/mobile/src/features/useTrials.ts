import { useCallback, useEffect, useRef, useState } from 'react';
import type { TrialView } from '@ev360/contracts';
import { useDriver } from '@/services/DriverProvider';
import type { KM } from '@/locales/i18n.km';

export function useTrials() {
  const { api } = useDriver();
  const [view, setView] = useState<TrialView>();
  const [error, setError] = useState<keyof typeof KM>();
  const [saving, setSaving] = useState(false);
  const loading = useRef<AbortController | null>(null);
  const active = useRef(false);

  const refresh = useCallback(async () => {
    if (active.current) return;
    loading.current?.abort();
    const controller = new AbortController();
    loading.current = controller;
    setError(undefined);
    try {
      const current = await api.trials(controller.signal);
      if (!controller.signal.aborted) setView(current);
    } catch {
      if (!controller.signal.aborted) setError('Could not load your data. Check your connection.');
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    return () => loading.current?.abort();
  }, [refresh]);

  async function save(change: () => Promise<TrialView>, failure: keyof typeof KM) {
    if (active.current) return false;
    loading.current?.abort();
    active.current = true;
    setSaving(true);
    setError(undefined);
    try {
      setView(await change());
      return true;
    } catch (cause) {
      setError(cause instanceof Error && cause.message === 'This time is already booked'
        ? 'This time is already booked. Choose another time.' : failure);
      return false;
    } finally {
      active.current = false;
      setSaving(false);
    }
  }

  return { view, error, saving, save, refresh };
}
