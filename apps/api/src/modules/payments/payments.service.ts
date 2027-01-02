import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service } from '../../ev360.service.js';
import { demoEnabled } from '../../store.js';
import { SimulationDto } from './payments.dto.js';
import { PinService } from './pin.service.js';

@Injectable()
export class PaymentsService {
  constructor(
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
    @Inject(PinService) private readonly pins: PinService,
  ) {}

  async simulate(driver: string, input: SimulationDto) {
    if (!demoEnabled()) throw new NotFoundException();
    this.pins.confirm(driver, input);
    const { accepted, my_ev } = await this.journey.driverView(driver);
    const next = my_ev?.next;
    if (!accepted || !next || next.n !== input.n) throw new ConflictException('Check the next payment');
    await this.db.call('simulate_payment', {
      p_driver: driver,
      p_offer: accepted.id,
      p_n: next.n,
      p_amount: next.amount,
      p_method: input.method,
    });
    return this.journey.driverView(driver);
  }
}
