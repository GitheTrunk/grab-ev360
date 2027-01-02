// Passwords for dealers and admin. Drivers have none: the driver app says who they are.
import { HttpException, HttpStatus } from '@nestjs/common';
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((done, fail) => scrypt(password.normalize('NFKC'), salt, 32, (e, key) => (e ? fail(e) : done(key))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}.${(await derive(password, salt)).toString('base64url')}`;
}

export async function checkPassword(password: string, hash: string) {
  const [salt = '', key = ''] = hash.split('.');
  const right = Buffer.from(key, 'base64url');
  const seen = await derive(password, Buffer.from(salt, 'base64url'));
  return seen.length === right.length && timingSafeEqual(seen, right);
}

/** Easy to read out on the phone: no letters or digits that look alike. About 59 bits. */
export function makePassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

/** Equal texts, without showing through timing how much of them matches. */
export const sameText = (a: string, b: string) => {
  const digest = (x: string) => createHash('sha256').update(x).digest();
  return timingSafeEqual(digest(a), digest(b));
};

/** Process-local credentials for explicitly enabled demos. */
export function demoPassword(role: 'admin' | 'dealer' | 'driver') {
  const { ADMIN_PASSWORD, DEALER_PASSWORD, DRIVER_PASSWORD } = process.env;
  const all = [ADMIN_PASSWORD, DEALER_PASSWORD, DRIVER_PASSWORD].filter(Boolean);
  if (new Set(all).size < all.length) return null;
  const value = { admin: ADMIN_PASSWORD, dealer: DEALER_PASSWORD, driver: DRIVER_PASSWORD }[role];
  return value && value.length >= 12 && value.length <= 200 && value.trim() === value ? value : null;
}
export const adminVersion = (password: string) => createHash('sha256').update(`admin:${password}`).digest('base64url').slice(0, 16);

const WINDOW = 60_000;
const TRIES = 5;

/** Slows down guessing: five wrong tries a minute for each account. Each running copy of the API counts for itself. */
export class GuessGuard {
  private readonly failed = new Map<string, number[]>();

  check(who: string) {
    const recent = (this.failed.get(who) ?? []).filter((at) => at > Date.now() - WINDOW);
    if (recent.length >= TRIES) throw new HttpException('Too many tries. Wait a minute and try again', HttpStatus.TOO_MANY_REQUESTS);
    if (recent.length) this.failed.set(who, recent);
    else this.failed.delete(who);
  }

  count(who: string) {
    if (this.failed.size > 5000) this.failed.clear();
    this.failed.set(who, [...(this.failed.get(who) ?? []), Date.now()]);
  }
}
