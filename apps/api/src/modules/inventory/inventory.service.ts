import { Inject, Injectable } from '@nestjs/common';
import type { InventoryView } from '@ev360/contracts';
import { OperationsRepository } from '../../database/operations.repository.js';
import { UnitDto } from './inventory.dto.js';

@Injectable()
export class InventoryService {
  constructor(@Inject(OperationsRepository) private readonly db: OperationsRepository) {}

  inventory(dealer: string) {
    return this.db.call<InventoryView>('inventory', { p_dealer: dealer });
  }

  addUnit(dealer: string, input: UnitDto) {
    return this.db.call<InventoryView>('add_unit', {
      p_dealer: dealer,
      p_ev: input.evId,
      p_serial: input.serial.trim(),
    });
  }
}
