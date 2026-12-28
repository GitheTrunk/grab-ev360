// The line between the driver app and EV360. This is the only file that changes when a real driver app opens EV360:
// with Grab, `enter` becomes IdentityModule.authorize() and `leave` becomes ContainerModule.close(),
// both from @grabjs/superapp-sdk. That needs a client id from Grab, so here a stand-in driver app plays the other side.
import { api } from '../api';

/** What the driver is asked to share. EV360 asks for nothing else. */
export const SCOPES = ['profile', 'vehicle', 'trips', 'earnings'] as const;

const TOKEN = 'ev360-session';
const WHO = 'ev360-driver';
let memory: Record<string, string> = {}; // when the browser blocks storage
const read = (k: string) => { try { return sessionStorage.getItem(k) ?? memory[k] ?? null; } catch { return memory[k] ?? null; } };
const write = (k: string, v: string) => { memory[k] = v; try { sessionStorage.setItem(k, v); } catch { /* kept in memory */ } };

export const session = {
  token: () => read(TOKEN),
  /** Whose session this is, so the stand-in app does not open one driver's EV360 for another. */
  driver: () => read(WHO),
  end: () => { memory = {}; try { sessionStorage.removeItem(TOKEN); sessionStorage.removeItem(WHO); } catch { /* nothing stored */ } },
};

/** The driver agreed: swap the driver app's one-minute code for an EV360 session. */
export async function enter(driverId: string) {
  const { code } = await api.hostAuthorize(driverId, SCOPES);
  const { token } = await api.startSession(code);
  write(TOKEN, token);
  write(WHO, driverId);
}

/** Where the close button goes. */
export const leave = () => `/app${session.driver() ? `?as=${session.driver()}` : ''}`;
