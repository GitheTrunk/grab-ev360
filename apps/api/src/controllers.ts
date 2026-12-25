import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { Ev360Service } from './ev360.service.js';

// NOT SAFE FOR REAL USERS YET: ids come from the address, so anyone can act as anyone.
// Task A2 (sign-in and roles) replaces these ids with the signed-in user.
//
// Every route uses @Inject(Ev360Service) explicitly, so dependency injection works
// even when a bundler drops TypeScript decorator metadata.

@Controller()
export class MetaController {
  @Get('health')
  health() {
    return { ok: true };
  }
}

@Controller('drivers/:id')
export class DriverController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view(@Param('id') id: string) {
    return this.svc.driverView(id);
  }

  @Post('request')
  @HttpCode(200)
  request(@Param('id') id: string) {
    return this.svc.requestOffers(id);
  }

  @Post('offers/:offerId/accept')
  @HttpCode(200)
  accept(@Param('id') id: string, @Param('offerId') offerId: string) {
    return this.svc.acceptOffer(id, offerId);
  }

  @Post('handover')
  @HttpCode(200)
  handover(@Param('id') id: string, @Body() body: { at?: unknown }) {
    return this.svc.proposeHandover(id, body ?? {});
  }
}

@Controller('dealers/:id')
export class DealerController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view(@Param('id') id: string) {
    return this.svc.dealerView(id);
  }

  @Post('offers')
  @HttpCode(200)
  offer(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.sendOffer(id, body ?? {});
  }
}

@Controller('staff')
export class StaffController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view() {
    return this.svc.staffView();
  }
}
