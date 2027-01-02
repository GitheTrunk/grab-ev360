import { Inject, Injectable } from '@nestjs/common';
import type { TrialView } from '@ev360/contracts';
import { OperationsRepository } from '../../database/operations.repository.js';

@Injectable()
export class ReferralsService {
  constructor(@Inject(OperationsRepository) private readonly db: OperationsRepository) {}

  refer(driver: string, code: string) {
    return this.db.call<TrialView>('refer', { p_driver: driver, p_code: code });
  }
}
