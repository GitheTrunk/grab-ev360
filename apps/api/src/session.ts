// Who the driver is, without a sign-in screen. The driver app already knows, so after the driver agrees to share data
// it gives EV360 a short-lived code, and the API swaps that code for a session: the OAuth 2.0 code flow, in small.
// With Grab, the code would come from GrabID through IdentityModule.authorize() in @grabjs/superapp-sdk,
// and `redeem` would exchange it with GrabID instead of checking our own signature.
import { UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** The data EV360 asks the driver app for. The plan needs all four, so there is no half permission. */
export const SCOPES = ['profile', 'vehicle', 'trips', 'earnings'] as const;

const CODE_SECONDS = 60;
const SESSION_SECONDS = 8 * 3600;

// Without a setting, sessions end when the API restarts. That is fine on a developer's computer only.
const local = randomBytes(32).toString('hex');
function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('Set SESSION_SECRET');
  return local;
}
const mac = (body: string) => createHmac('sha256', secret()).update(body).digest();

type Role = 'driver' | 'dealer' | 'staff';
/** `v` ties a session to the password it was made with, so a new password ends the old sessions. */
interface Claims { kind: 'code' | 'session'; role: Role; who: string; v: string; exp: number }
export type Session = Pick<Claims, 'who' | 'v'>;

const REFUSED: Record<Role, string> = { driver: 'Open EV360 from your driver app', dealer: 'Sign in first', staff: 'Sign in first' };

function sign(claims: Omit<Claims, 'exp'>, seconds: number) {
  const body = Buffer.from(JSON.stringify({ ...claims, exp: Date.now() + seconds * 1000 } satisfies Claims)).toString('base64url');
  return `${body}.${mac(body).toString('base64url')}`;
}

function open(kind: Claims['kind'], role: Role, token: unknown): Session {
  const [body = '', given = ''] = typeof token === 'string' ? token.split('.') : [];
  const seen = Buffer.from(given, 'base64url');
  const right = mac(body);
  const claims = seen.length === right.length && timingSafeEqual(seen, right) ? (JSON.parse(Buffer.from(body, 'base64url').toString()) as Claims) : null;
  if (!claims || claims.kind !== kind || claims.role !== role || claims.exp < Date.now()) throw new UnauthorizedException(REFUSED[role]);
  return { who: claims.who, v: claims.v };
}
const bearer = (authorization?: string) => authorization?.replace(/^Bearer /, '');

/** What the driver app hands over when the driver agrees. */
export const issueCode = (driver: string) => sign({ kind: 'code', role: 'driver', who: driver, v: '' }, CODE_SECONDS);
export const redeem = (code: unknown) => ({ token: sign({ kind: 'session', role: 'driver', who: open('code', 'driver', code).who, v: '' }, SESSION_SECONDS) });
export const driverFrom = (authorization?: string) => open('session', 'driver', bearer(authorization)).who;

export const signedIn = (role: 'dealer' | 'staff', who: string, v: string) => ({ token: sign({ kind: 'session', role, who, v }, SESSION_SECONDS) });
export const sessionFrom = (role: 'dealer' | 'staff', authorization?: string) => open('session', role, bearer(authorization));

/** The stand-in driver app lets anyone be any test driver, so on a server it has to be switched on. */
export const demoHost = () => process.env.NODE_ENV !== 'production' || process.env.DEMO_HOST === 'true';
