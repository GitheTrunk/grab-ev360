import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { DealerDeskService } from './dealer-desk.service.js';
import { DriverFlowService } from './driver-flow.service.js';
import { DealerDeskController, DriverFlowController, PlanReviewController } from './flow.controller.js';

@Module({
  imports: [PaymentsModule],
  controllers: [DriverFlowController, DealerDeskController, PlanReviewController],
  providers: [DriverFlowService, DealerDeskService],
})
export class FlowModule {}
