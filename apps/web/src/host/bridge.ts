import { readSession, useSessionValue, writeSession } from '@/services/sessionStorage';

const TOKEN = 'ev360-session';
const WHO = 'ev360-driver';

export const useDriverSession = () => useSessionValue(TOKEN);

export const session = {
  token: () => readSession(TOKEN),
  driver: () => readSession(WHO),
  start(token: string, driverId: string | null = null) {
    writeSession(TOKEN, token);
    writeSession(WHO, driverId);
  },
  end() {
    writeSession(TOKEN, null);
    writeSession(WHO, null);
  },
};

/** Where a driver signs in. */
export const SIGN_IN = '/app';
