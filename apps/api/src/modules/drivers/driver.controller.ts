import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { DriverDetailsDto, OfferRequestDto } from './driver.dto.js';

@Role('driver')
@ApiTags('Drivers')
@Controller('driver')
export class DriverController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Get()
  @View('DriverView')
  view(@Actor() id: string) {
    return this.journey.driverView(id);
  }

  @Post('details')
  @HttpCode(200)
  @View('DriverView')
  details(@Actor() id: string, @Body() body: DriverDetailsDto) {
    return this.journey.setDetails(id, body);
  }

  @Post('request')
  @HttpCode(200)
  @View('DriverView')
  request(@Actor() id: string, @Body() body: OfferRequestDto) {
    return this.journey.requestOffers(id, body.evId, body.productId);
  }

  @Post('request/cancel')
  @HttpCode(200)
  @View('DriverView')
  cancel(@Actor() id: string) {
    return this.journey.cancelRequest(id);
  }
}
