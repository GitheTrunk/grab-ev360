import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { PaymentDto } from '../dealers/dealer.dto.js';
import { SimulationDto } from './payments.dto.js';
import { PaymentsService } from './payments.service.js';

@Role('driver')
@ApiTags('Payments')
@Controller('driver')
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly service: PaymentsService) {}

  @Post('payments/simulate')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  @View('DriverView')
  simulate(@Actor() id: string, @Body() body: SimulationDto) {
    return this.service.simulate(id, body);
  }
}

@Role('dealer')
@ApiTags('Payments')
@Controller('dealer')
export class DealerPaymentsController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Post('requests/:requestId/payments')
  @HttpCode(200)
  @View('DealerView')
  payment(@Actor() dealerId: string, @Param('requestId') requestId: string, @Body() body: PaymentDto) {
    return this.journey.recordPayment(dealerId, requestId, body.n);
  }
}
