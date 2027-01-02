import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { TrialView } from '@ev360/contracts';
import { TRIAL_DAYS } from '@ev360/shared';
import { OperationsRepository } from '../../database/operations.repository.js';
import { TrialDto } from './trials.dto.js';

@Injectable()
export class TrialsService {
  constructor(@Inject(OperationsRepository) private readonly db: OperationsRepository) {}

  trials(driver: string) {
    return this.db.call<TrialView>('trials', { p_driver: driver });
  }

  bookTrial(driver: string, input: TrialDto) {
    const start = Date.parse(input.start);
    const duration = Date.parse(input.end) - start;
    if (
      !Number.isFinite(duration) ||
      start <= Date.now() ||
      duration <= 0 ||
      duration > TRIAL_DAYS * 86_400_000
    ) {
      throw new BadRequestException('Choose a future time and up to 7 days');
    }
    return this.db.call<TrialView>('book_trial', {
      p_driver: driver,
      p_unit: input.unitId,
      p_start: input.start,
      p_end: input.end,
    });
  }
}
