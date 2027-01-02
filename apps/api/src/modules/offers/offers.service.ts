import { Inject, Injectable } from '@nestjs/common';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service } from '../../ev360.service.js';

@Injectable()
export class OffersService {
  constructor(
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
  ) {}

  async decline(driver: string, offerId: string) {
    await this.db.call('decline_offer', { p_driver: driver, p_offer: offerId });
    return this.journey.driverView(driver);
  }
}
