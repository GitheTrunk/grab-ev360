import { Inject, Injectable } from '@nestjs/common';
import type { InventoryView } from '@ev360/contracts';
import { OperationsRepository } from '../../database/operations.repository.js';
import { InspectionDto } from './inspections.dto.js';

@Injectable()
export class InspectionsService {
  constructor(@Inject(OperationsRepository) private readonly db: OperationsRepository) {}

  inspect(dealer: string, requestId: string, input: InspectionDto) {
    return this.db.call<InventoryView>('inspect', {
      p_dealer: dealer,
      p_request: requestId,
      p_value: input.value,
      p_notes: input.notes.trim(),
    });
  }
}
