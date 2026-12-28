import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Inject, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { Ev360Service } from './ev360.service.js';
import { demoHost, driverFrom, issueCode, redeem, SCOPES } from './session.js';

// NOT SAFE FOR REAL USERS YET: dealer ids come from the address and the staff routes are open.
// Task A2 (sign-in for dealers and staff) closes them. Drivers already have a session.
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

const demoOnly = () => {
  if (!demoHost()) throw new NotFoundException();
};

/** The stand-in driver app. With Grab, all of this is Grab's own app and GrabID. */
@Controller('host/drivers')
export class HostController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  drivers() {
    demoOnly();
    return this.svc.hostDrivers();
  }

  @Get(':id')
  home(@Param('id') id: string) {
    demoOnly();
    return this.svc.hostHome(id);
  }

  /** The driver tapped Allow. */
  @Post(':id/authorize')
  @HttpCode(200)
  async authorize(@Param('id') id: string, @Body() body: { scopes?: unknown }) {
    demoOnly();
    const given = Array.isArray(body?.scopes) ? body.scopes : [];
    if (!SCOPES.every((x) => given.includes(x))) throw new ForbiddenException('EV360 needs this data to work out a plan');
    const { driver } = await this.svc.hostHome(id);
    return { code: issueCode(driver.id) };
  }
}

@Controller('session')
export class SessionController {
  @Post()
  @HttpCode(200)
  start(@Body() body: { code?: unknown }) {
    return redeem(body?.code);
  }
}

/** The driver is always the one in the session, never an id from the address. */
@Controller('driver')
export class DriverController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view(@Headers('authorization') auth: string) {
    return this.svc.driverView(driverFrom(auth));
  }

  @Post('loans')
  @HttpCode(200)
  loans(@Headers('authorization') auth: string, @Body() body: { perDay?: unknown }) {
    return this.svc.setOtherLoans(driverFrom(auth), body?.perDay);
  }

  @Post('request')
  @HttpCode(200)
  request(@Headers('authorization') auth: string, @Body() body: { evId?: unknown }) {
    return this.svc.requestOffers(driverFrom(auth), body?.evId);
  }

  @Post('offers/:offerId/accept')
  @HttpCode(200)
  accept(@Headers('authorization') auth: string, @Param('offerId') offerId: string) {
    return this.svc.acceptOffer(driverFrom(auth), offerId);
  }

  @Post('handover')
  @HttpCode(200)
  handover(@Headers('authorization') auth: string, @Body() body: { at?: unknown }) {
    return this.svc.proposeHandover(driverFrom(auth), body ?? {});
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

  @Post('requests/:requestId/confirm')
  @HttpCode(200)
  confirm(@Param('id') id: string, @Param('requestId') requestId: string, @Body() body: { at?: unknown }) {
    return this.svc.confirmHandover(id, requestId, body?.at);
  }

  @Post('requests/:requestId/complete')
  @HttpCode(200)
  complete(@Param('id') id: string, @Param('requestId') requestId: string) {
    return this.svc.completeHandover(id, requestId);
  }
}

@Controller('staff')
export class StaffController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view() {
    return this.svc.staffView();
  }

  @Post('products')
  @HttpCode(200)
  addProduct(@Body() body: Record<string, unknown>) {
    return this.svc.addProduct(body ?? {});
  }

  @Patch('products/:id')
  editProduct(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.editProduct(id, body ?? {});
  }

  @Patch('evs/:id')
  editEv(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.editEv(id, body ?? {});
  }
}
