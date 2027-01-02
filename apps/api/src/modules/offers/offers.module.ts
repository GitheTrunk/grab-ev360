import { Module } from '@nestjs/common';
import { OffersController, DealerOffersController } from './offers.controller.js';
import { OffersService } from './offers.service.js';

@Module({
  controllers: [OffersController, DealerOffersController],
  providers: [OffersService],
})
export class OffersModule {}
