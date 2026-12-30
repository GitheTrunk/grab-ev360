import { Body, Controller, ForbiddenException, Get, Headers, HttpCode, Inject, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { Ev360Service } from './ev360.service.js';
import { demoHost, driverFrom, issueCode, redeem, SCOPES } from './session.js';

// Every route except health, sign-in and the stand-in driver app starts by checking who is asking.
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
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Post()
  @HttpCode(200)
  start(@Body() body: { code?: unknown }) {
    return redeem(body?.code);
  }

  /** Dealers and staff. */
  @Post('sign-in')
  @HttpCode(200)
  signIn(@Body() body: { role?: unknown; code?: unknown; password?: unknown }) {
    return this.svc.signIn(body ?? {});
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

  @Post('details')
  @HttpCode(200)
  details(@Headers('authorization') auth: string, @Body() body: { tradeIn?: unknown; vehicleLoan?: unknown; perDay?: unknown }) {
    return this.svc.setDetails(driverFrom(auth), body ?? {});
  }

  @Post('request')
  @HttpCode(200)
  request(@Headers('authorization') auth: string, @Body() body: { evId?: unknown; productId?: unknown }) {
    return this.svc.requestOffers(driverFrom(auth), body?.evId, body?.productId);
  }

  @Post('request/cancel')
  @HttpCode(200)
  cancel(@Headers('authorization') auth: string) {
    return this.svc.cancelRequest(driverFrom(auth));
  }

  @Post('trial')
  @HttpCode(200)
  trial(@Headers('authorization') auth: string, @Body() body: { evId?: unknown; day?: unknown }) {
    return this.svc.bookTrial(driverFrom(auth), body ?? {});
  }

  @Post('trial/cancel')
  @HttpCode(200)
  cancelTrial(@Headers('authorization') auth: string) {
    return this.svc.cancelTrial(driverFrom(auth));
  }

  @Get('help')
  help(@Headers('authorization') auth: string) {
    return this.svc.help(driverFrom(auth));
  }

  /** A question for the EV Assistant. Nothing the driver types is stored. */
  @Post('ask')
  @HttpCode(200)
  ask(@Headers('authorization') auth: string, @Body() body: { question?: unknown; lang?: unknown }) {
    return this.svc.ask(driverFrom(auth), body ?? {});
  }

  @Post('offers/:offerId/accept')
  @HttpCode(200)
  accept(@Headers('authorization') auth: string, @Param('offerId') offerId: string) {
    return this.svc.acceptOffer(driverFrom(auth), offerId);
  }

  @Post('check')
  @HttpCode(200)
  bookCheck(@Headers('authorization') auth: string, @Body() body: { at?: unknown }) {
    return this.svc.bookCheck(driverFrom(auth), body ?? {});
  }

  @Post('check/agree')
  @HttpCode(200)
  agreeCheck(@Headers('authorization') auth: string, @Body() body: { decidedAt?: unknown }) {
    return this.svc.agreeCheck(driverFrom(auth), body?.decidedAt);
  }

  @Post('check/leave')
  @HttpCode(200)
  leaveDealer(@Headers('authorization') auth: string) {
    return this.svc.leaveDealer(driverFrom(auth));
  }

  @Post('handover')
  @HttpCode(200)
  handover(@Headers('authorization') auth: string, @Body() body: { at?: unknown }) {
    return this.svc.proposeHandover(driverFrom(auth), body ?? {});
  }
}

/** The dealer is always the one signed in, never an id from the address. */
@Controller('dealer')
export class DealerController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  async view(@Headers('authorization') auth: string) {
    return this.svc.dealerView(await this.svc.dealerFrom(auth));
  }

  @Post('offers')
  @HttpCode(200)
  async offer(@Headers('authorization') auth: string, @Body() body: Record<string, unknown>) {
    return this.svc.sendOffer(await this.svc.dealerFrom(auth), body ?? {});
  }

  @Post('trials/:trialId/:step')
  @HttpCode(200)
  async trial(@Headers('authorization') auth: string, @Param('trialId') trialId: string, @Param('step') step: string) {
    return this.svc.moveTrial(await this.svc.dealerFrom(auth), trialId, step);
  }

  @Post('requests/:requestId/decline')
  @HttpCode(200)
  async decline(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: { reason?: unknown; note?: unknown }) {
    return this.svc.declineRequest(await this.svc.dealerFrom(auth), requestId, body ?? {});
  }

  @Post('requests/:requestId/payments')
  @HttpCode(200)
  async payment(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: { n?: unknown }) {
    return this.svc.recordPayment(await this.svc.dealerFrom(auth), requestId, body?.n);
  }

  @Post('requests/:requestId/check/confirm')
  @HttpCode(200)
  async confirmCheck(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: { at?: unknown }) {
    return this.svc.confirmCheck(await this.svc.dealerFrom(auth), requestId, body?.at);
  }

  @Post('requests/:requestId/check')
  @HttpCode(200)
  async recordCheck(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: Record<string, unknown>) {
    return this.svc.recordCheck(await this.svc.dealerFrom(auth), requestId, body ?? {});
  }

  @Post('requests/:requestId/visit/cancel')
  @HttpCode(200)
  async cancelVisit(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: { at?: unknown }) {
    return this.svc.cancelVisit(await this.svc.dealerFrom(auth), requestId, body?.at);
  }

  @Post('requests/:requestId/confirm')
  @HttpCode(200)
  async confirm(@Headers('authorization') auth: string, @Param('requestId') requestId: string, @Body() body: { at?: unknown }) {
    return this.svc.confirmHandover(await this.svc.dealerFrom(auth), requestId, body?.at);
  }

  @Post('requests/:requestId/complete')
  @HttpCode(200)
  async complete(@Headers('authorization') auth: string, @Param('requestId') requestId: string) {
    return this.svc.completeHandover(await this.svc.dealerFrom(auth), requestId);
  }
}

@Controller('staff')
export class StaffController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view(@Headers('authorization') auth: string) {
    this.svc.assertStaff(auth);
    return this.svc.staffView();
  }

  @Post('products')
  @HttpCode(200)
  addProduct(@Headers('authorization') auth: string, @Body() body: Record<string, unknown>) {
    this.svc.assertStaff(auth);
    return this.svc.addProduct(body ?? {});
  }

  @Patch('products/:id')
  editProduct(@Headers('authorization') auth: string, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    this.svc.assertStaff(auth);
    return this.svc.editProduct(id, body ?? {});
  }

  @Patch('evs/:id')
  editEv(@Headers('authorization') auth: string, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    this.svc.assertStaff(auth);
    return this.svc.editEv(id, body ?? {});
  }

  @Post('dealers/:id/password')
  @HttpCode(200)
  password(@Headers('authorization') auth: string, @Param('id') id: string) {
    this.svc.assertStaff(auth);
    return this.svc.newDealerPassword(id);
  }

  @Post('dealers/:id/block')
  @HttpCode(200)
  block(@Headers('authorization') auth: string, @Param('id') id: string) {
    this.svc.assertStaff(auth);
    return this.svc.blockDealer(id);
  }
}
