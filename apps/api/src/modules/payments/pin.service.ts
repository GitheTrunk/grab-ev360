import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { DEMO_PIN } from '../../dev-data.js';
import { sameText } from '../../passwords.js';
import { demoEnabled } from '../../store.js';

const WINDOW = 15 * 60_000;
const TRIES = 3;

/**
 * Confirms a demonstration payment. No bank is connected, so this exists only in a demo.
 * Three wrong PINs stop every payment of that driver for 15 minutes. Each running API counts for itself.
 */
@Injectable()
export class PinService {
  private readonly wrong = new Map<string, number[]>();

  confirm(driver: string, { method, pin }: { method: 'pin' | 'khqr'; pin?: string }) {
    if (!demoEnabled()) throw new NotFoundException();
    const recent = (this.wrong.get(driver) ?? []).filter((at) => at > Date.now() - WINDOW);
    if (recent.length >= TRIES)
      throw new HttpException(
        'Three wrong PINs. Wait 15 minutes and try again',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (method === 'khqr') return;
    if (sameText(pin ?? '', DEMO_PIN)) {
      this.wrong.delete(driver);
      return;
    }
    if (this.wrong.size > 5000) this.wrong.clear();
    this.wrong.set(driver, [...recent, Date.now()]);
    throw new ForbiddenException('Wrong PIN');
  }
}
