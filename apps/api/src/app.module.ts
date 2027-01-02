import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AssistantModule } from './modules/assistant/assistant.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { InspectionsModule } from './modules/inspections/inspections.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { TrialsModule } from './modules/trials/trials.module.js';
import { ReferralsModule } from './modules/referrals/referrals.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { OffersModule } from './modules/offers/offers.module.js';
import { AppointmentsModule } from './modules/appointments/appointments.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { FlowModule } from './modules/flow/flow.module.js';
import { TradeInModule } from './modules/trade-in/trade-in.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 240 }] }),
    TradeInModule,
    AuthModule,
    AdminModule,
    InspectionsModule,
    InventoryModule,
    TrialsModule,
    ReferralsModule,
    PaymentsModule,
    OffersModule,
    AppointmentsModule,
    FlowModule,
    AssistantModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
