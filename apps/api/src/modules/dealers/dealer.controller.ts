import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { DeclineDto } from './dealer.dto.js';

@Role('dealer')
@ApiTags('Dealers')
@Controller('dealer')
export class DealerController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Get()
  @View('DealerView')
  view(@Actor() dealerId: string) {
    return this.journey.dealerView(dealerId);
  }

  @Post('requests/:requestId/decline')
  @HttpCode(200)
  @View('DealerView')
  decline(@Actor() dealerId: string, @Param('requestId') requestId: string, @Body() body: DeclineDto) {
    return this.journey.declineRequest(dealerId, requestId, body);
  }
}
