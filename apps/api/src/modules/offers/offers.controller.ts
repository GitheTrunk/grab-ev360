import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { Ev360Service } from '../../ev360.service.js';
import { OfferDto } from '../dealers/dealer.dto.js';
import { OffersService } from './offers.service.js';
import { ReviewedOfferDto } from './reviewed-offer.dto.js';

@Role('driver')
@ApiTags('Offers')
@Controller('driver')
export class OffersController {
  constructor(
    @Inject(OffersService) private readonly service: OffersService,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
  ) {}

  @Post('offers/:offerId/accept')
  @HttpCode(200)
  @View('DriverView')
  accept(@Actor() id: string, @Param('offerId') offerId: string, @Body() reviewed: ReviewedOfferDto) {
    return this.journey.acceptOffer(id, offerId, reviewed);
  }

  @Post('offers/:offerId/decline')
  @HttpCode(200)
  @View('DriverView')
  decline(@Actor() id: string, @Param('offerId') offerId: string) {
    return this.service.decline(id, offerId);
  }
}

@Role('dealer')
@ApiTags('Offers')
@Controller('dealer')
export class DealerOffersController {
  constructor(@Inject(Ev360Service) private readonly journey: Ev360Service) {}

  @Post('offers')
  @HttpCode(200)
  @View('DealerView')
  offer(@Actor() dealerId: string, @Body() body: OfferDto) {
    return this.journey.sendOffer(dealerId, { ...body });
  }
}
