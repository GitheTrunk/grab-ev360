// Isolated demo sessions. Hosted requests use Supabase Auth in AuthService.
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

type Role = 'driver' | 'dealer' | 'admin';
/** `v` ties a session to the password it was made with, so a new password ends the old sessions. */
interface Claims { kind: 'session'; role: Role; who: string; v: string; exp: number }
export type Session = Pick<Claims, 'who' | 'v'>;

const REFUSED: Record<Role, string> = { driver: 'Open EV360 from your driver app', dealer: 'Sign in first', admin: 'Sign in first' };

function sign(claims: Omit<Claims, 'exp'>, seconds: number) {
  const body = Buffer.from(JSON.stringify({ ...claims, exp: Date.now() + seconds * 1000 } satisfies Claims)).toString('base64url');
  return `${body}.${mac(body).toString('base64url')}`;
}

/** Sessions that ended before their time. Only real ones get in, so nobody can fill the memory. */
const ended = new Map<string, number>();
export function endSession(authorization?: string) {
  const token = bearer(authorization);
  const now = Date.now();
  for (const [key, expires] of ended) if (expires <= now) ended.delete(key);
  const claims = token && /^[\w-]+\.[\w-]+$/.test(token) ? claimsOf(token) : null;
  if (claims && claims.exp > now) ended.set(token!, claims.exp);
}

/** The content of a token that we signed. */
function claimsOf(token: string): Claims | null {
  const [body, given] = token.split('.');
  const seen = Buffer.from(given, 'base64url');
  const right = mac(body);
  return seen.length === right.length && timingSafeEqual(seen, right) ? (JSON.parse(Buffer.from(body, 'base64url').toString()) as Claims) : null;
}

function open(kind: Claims['kind'], role: Role, token: unknown): Session {
  if (typeof token !== 'string' || !/^[\w-]+\.[\w-]+$/.test(token)) throw new UnauthorizedException(REFUSED[role]);
  const claims = claimsOf(token);
  if (!claims || claims.kind !== kind || claims.role !== role || claims.exp < Date.now() || ended.has(token)) throw new UnauthorizedException(REFUSED[role]);
  return { who: claims.who, v: claims.v };
}
const bearer = (authorization?: string) => authorization?.match(/^Bearer (\S+)$/i)?.[1];

/** What the driver app hands over when the driver agrees. */
const pending = new Map<string, { driver: string; expires: number }>();
export function issueCode(driver: string) {
  const now = Date.now();
  for (const [code, grant] of pending) {
    if (grant.expires <= now) pending.delete(code);
  }
  const code = randomBytes(32).toString('base64url');
  pending.set(code, { driver, expires: now + CODE_SECONDS * 1000 });
  return code;
}

export function redeem(code: unknown) {
  if (typeof code !== 'string') throw new UnauthorizedException(REFUSED.driver);
  const grant = pending.get(code);
  pending.delete(code);
  if (!grant || grant.expires <= Date.now()) throw new UnauthorizedException(REFUSED.driver);
  return driverSession(grant.driver);
}
export const driverSession = (id: string) => ({ token: sign({ kind: 'session', role: 'driver', who: id, v: '' }, SESSION_SECONDS) });
export const driverFrom = (authorization?: string) => open('session', 'driver', bearer(authorization)).who;

export const signedIn = (role: 'dealer' | 'admin', who: string, v: string) => ({ token: sign({ kind: 'session', role, who, v }, SESSION_SECONDS) });
export const sessionFrom = (role: 'dealer' | 'admin', authorization?: string) => open('session', role, bearer(authorization));
