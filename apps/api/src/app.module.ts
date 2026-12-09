import { Module } from '@nestjs/common';
import { DealerController, DriverController, GrabController, MetaController } from './controllers.js';
import { Ev360Service } from './ev360.service.js';
import { STORE, createStore } from './store.js';

@Module({
  controllers: [MetaController, DriverController, DealerController, GrabController],
  providers: [{ provide: STORE, useFactory: createStore }, Ev360Service],
})
export class AppModule {}
