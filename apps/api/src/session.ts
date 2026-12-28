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

interface Claims { kind: 'code' | 'session'; driver: string; exp: number }

function sign(kind: Claims['kind'], driver: string, seconds: number) {
  const claims: Claims = { kind, driver, exp: Date.now() + seconds * 1000 };
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${body}.${mac(body).toString('base64url')}`;
}

function open(kind: Claims['kind'], token: unknown) {
  const [body = '', given = ''] = typeof token === 'string' ? token.split('.') : [];
  const seen = Buffer.from(given, 'base64url');
  const right = mac(body);
  const claims = seen.length === right.length && timingSafeEqual(seen, right) ? (JSON.parse(Buffer.from(body, 'base64url').toString()) as Claims) : null;
  if (!claims || claims.kind !== kind || claims.exp < Date.now()) throw new UnauthorizedException('Open EV360 from your driver app');
  return claims.driver;
}

/** What the driver app hands over when the driver agrees. */
export const issueCode = (driver: string) => sign('code', driver, CODE_SECONDS);
export const redeem = (code: unknown) => ({ token: sign('session', open('code', code), SESSION_SECONDS) });
export const driverFrom = (authorization?: string) => open('session', authorization?.replace(/^Bearer /, ''));

/** The stand-in driver app lets anyone be any test driver, so on a server it has to be switched on. */
export const demoHost = () => process.env.NODE_ENV !== 'production' || process.env.DEMO_HOST === 'true';
