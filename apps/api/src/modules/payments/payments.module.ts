import { Module } from '@nestjs/common';
import { PaymentsController, DealerPaymentsController } from './payments.controller.js';
import { PinService } from './pin.service.js';
import { PaymentsService } from './payments.service.js';

@Module({
  controllers: [PaymentsController, DealerPaymentsController],
  providers: [PaymentsService, PinService],
  exports: [PinService],
})
export class PaymentsModule {}
