import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { HandoverDto } from '../drivers/driver.dto.js';

@Role('driver')
@ApiTags('Appointments')
@Controller('driver')
export class AppointmentsController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Post('handover')
  @HttpCode(200)
  @View('DriverView')
  handover(@Actor() id: string, @Body() body: HandoverDto) {
    return this.journey.proposeHandover(id, body);
  }
}

@Role('dealer')
@ApiTags('Appointments')
@Controller('dealer')
export class DealerAppointmentsController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Post('requests/:requestId/confirm')
  @HttpCode(200)
  @View('DealerView')
  confirm(@Actor() dealerId: string, @Param('requestId') requestId: string, @Body() body: HandoverDto) {
    return this.journey.confirmHandover(dealerId, requestId, body.at);
  }

  @Post('requests/:requestId/complete')
  @HttpCode(200)
  @View('DealerView')
  complete(@Actor() dealerId: string, @Param('requestId') requestId: string) {
    return this.journey.completeHandover(dealerId, requestId);
  }
}
