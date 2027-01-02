import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from '../../common/guards/access.guard.js';
import { HostController, SessionController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Module({
  controllers: [HostController, SessionController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AccessGuard }],
  exports: [AuthService],
})
export class AuthModule {}
