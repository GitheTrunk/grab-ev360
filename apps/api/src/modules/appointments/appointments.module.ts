import { Module } from '@nestjs/common';
import { AppointmentsController, DealerAppointmentsController } from './appointments.controller.js';

@Module({
  controllers: [AppointmentsController, DealerAppointmentsController],
})
export class AppointmentsModule {}
