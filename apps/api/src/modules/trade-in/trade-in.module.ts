import { OperationsRepository } from '../../database/operations.repository.js';
import { Global, Module } from '@nestjs/common';
import { STORE, createStore } from '../../store.js';
import { Ev360Service } from '../../ev360.service.js';
import { DealerController } from '../dealers/dealer.controller.js';
import { DriverController } from '../drivers/driver.controller.js';

@Global()
@Module({
  controllers: [DriverController, DealerController],
  providers: [{ provide: STORE, useFactory: createStore }, Ev360Service, OperationsRepository],
  exports: [STORE, Ev360Service, OperationsRepository],
})
export class TradeInModule {}
