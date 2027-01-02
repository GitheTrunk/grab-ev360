import { createClient } from '@ev360/api-client';
import type { DriverView } from '@ev360/contracts';
import Constants from 'expo-constants';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { allowDemo, apiOrigin } from './config';
import { persist, restore } from './session';
import { access, driverError } from '@/features/journey';
import type { KM } from '@/locales/i18n.km';

const origin = apiOrigin(process.env.EXPO_PUBLIC_API_URL, Constants.expoConfig?.hostUri, __DEV__);
const scopes = ['profile', 'vehicle', 'trips', 'earnings'];
type Client = ReturnType<typeof createClient>;
type Message = keyof typeof KM;
type Driver = {
  api: Client;
  demo: boolean;
  canSignIn: boolean;
  view: DriverView | null;
  screen: 'loading' | ReturnType<typeof access>;
  busy: boolean;
  error: Message | null;
  login: (code: string, password?: string) => void;
  logout: () => void;
  refresh: () => void;
  update: (request: () => Promise<DriverView>, review?: boolean) => Promise<boolean>;
};
const Context = createContext<Driver | null>(null);

export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing DriverProvider');
  return value;
}

export function useDriver() {
  const session = useSession();
  if (!session.view) throw new Error('Protected driver screen');
  return { ...session, view: session.view };
}

export function DriverProvider({ children }: { children: ReactNode }) {
  const token = useRef<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  const working = useRef(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [demo, setDemo] = useState(false);
  const [canSignIn, setCanSignIn] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [view, setView] = useState<DriverView | null>(null);
  const [error, setError] = useState<Message | null>(null);

  const logout = useCallback(() => {
    pending.current?.abort();
    token.current = null;
    setView(null);
    setReviewed(false);
    setReady(true);
    setError(null);
    void persist('', null).catch(() => setError('Could not clear this device. Try again.'));
  }, []);
  const api = useMemo(() => createClient({
    baseUrl: origin ?? '',
    token: role => role === 'driver' ? token.current : null,
    onUnauthorized: () => {
      logout();
      setError('Session expired. Sign in again.');
    },
  }), [logout]);

  const refresh = useCallback(async () => {
    if (working.current) return;
    if (!origin) {
      setError('Configure an API address for this device.');
      setReady(true);
      return;
    }
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    try {
      if (token.current === null) {
        setCanSignIn(false);
        const health = await api.health(signal);
        if (signal.aborted) return;
        if (health.demo && !allowDemo(__DEV__, process.env.EXPO_PUBLIC_AUTH_MODE)) {
          setError('Configure an API address for this device.');
          return;
        }
        const saved = await restore(origin);
        if (signal.aborted) return;
        setDemo(health.demo);
        setCanSignIn(true);
        token.current = saved?.token ?? null;
        setError(null);
        setReviewed(saved?.reviewed ?? false);
      }
      if (token.current) {
        const current = await api.driver(signal);
        if (!signal.aborted) {
          setView(current);
          setError(null);
        }
      }
    } catch {
      if (!signal.aborted) setError('Could not load your data. Check your connection.');
    } finally {
      if (!signal.aborted) setReady(true);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    return () => pending.current?.abort();
  }, [refresh]);

  const stage = view?.driver.stage;
  useEffect(() => {
    if (!stage) return;
    const wake = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    const waiting = stage === 'requested' || stage === 'handover' || stage === 'completed';
    const timer = waiting ? setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 15_000) : undefined;
    return () => {
      wake.remove();
      clearInterval(timer);
    };
  }, [stage, refresh]);

  async function update(request: () => Promise<DriverView>, review = false) {
    if (working.current || !origin) return false;
    pending.current?.abort();
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await request();
      if (!token.current) return false;
      setView(result);
      if (review) {
        await persist(origin, token.current, true);
        setReviewed(true);
      }
      return true;
    } catch (failure) {
      if (token.current || !view) {
        setError(driverError(failure, !!view));
      }
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function login(code: string, password = '') {
    if (!origin || !canSignIn) return;
    await update(async () => {
      const session = demo
        ? await api.startSession((await api.hostAuthorize(code, scopes)).code)
        : await api.signIn({ role: 'driver', code, password });
      token.current = session.token;
      try {
        const current = await api.driver();
        await persist(origin, session.token);
        return current;
      } catch (error) {
        token.current = null;
        throw error;
      }
    });
  }

  const screen = ready ? access(view, reviewed) : 'loading';
  return (
    <Context.Provider value={{ api, demo, canSignIn, view, screen, busy, error, login, logout, refresh, update }}>
      {children}
    </Context.Provider>
  );
}
