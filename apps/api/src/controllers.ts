import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { Ev360Service } from './ev360.service.js';

// Every route uses @Inject(Ev360Service) explicitly, so dependency injection works
// even when a bundler drops TypeScript decorator metadata.

@Controller()
export class MetaController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  root() {
    return { name: 'Grab EV360 showcase API', store: this.svc.storeKind, docs: 'See README.md for routes' };
  }

  @Get('health')
  health() {
    return { ok: true, store: this.svc.storeKind };
  }

  @Get('catalog')
  catalog() {
    return this.svc.catalog();
  }

  @Post('demo/reset')
  @HttpCode(200)
  reset() {
    return this.svc.reset();
  }
}

@Controller('drivers/:id')
export class DriverController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view(@Param('id') id: string) {
    return this.svc.driverView(id);
  }

  @Post('type')
  @HttpCode(200)
  type(@Param('id') id: string, @Body() body: { type?: unknown }) {
    return this.svc.setType(id, body ?? {});
  }

  @Post('trial')
  @HttpCode(200)
  trial(@Param('id') id: string) {
    return this.svc.startTrial(id);
  }

  @Post('offers/:offerId/accept')
  @HttpCode(200)
  accept(@Param('id') id: string, @Param('offerId') offerId: string) {
    return this.svc.acceptOffer(id, offerId);
  }

  @Post('handover')
  @HttpCode(200)
  handover(@Param('id') id: string, @Body() body: { slot?: unknown }) {
    return this.svc.handover(id, body ?? {});
  }

  @Post('plan')
  @HttpCode(200)
  plan(@Param('id') id: string, @Body() body: { planId?: unknown }) {
    return this.svc.setPlan(id, body ?? {});
  }

  @Post('rating')
  @HttpCode(200)
  rating(@Param('id') id: string) {
    return this.svc.rateTrip(id);
  }

  @Post('payoff')
  @HttpCode(200)
  payoff(@Param('id') id: string) {
    return this.svc.payOff(id);
  }

  @Post('resell')
  @HttpCode(200)
  resell(@Param('id') id: string) {
    return this.svc.resell(id);
  }

  @Post('charge')
  @HttpCode(200)
  payCharge(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.payCharge(id, body ?? {});
  }

  @Post('service')
  @HttpCode(200)
  book(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.bookService(id, body ?? {});
  }

  @Post('service/:bookingId/cancel')
  @HttpCode(200)
  cancel(@Param('id') id: string, @Param('bookingId') bookingId: string) {
    return this.svc.cancelService(id, bookingId);
  }

  @Post('support')
  @HttpCode(200)
  support(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.openTicket(id, body ?? {});
  }

  @Post('support/:ticketId/message')
  @HttpCode(200)
  supportMessage(@Param('id') id: string, @Param('ticketId') ticketId: string, @Body() body: Record<string, unknown>) {
    return this.svc.driverReply(id, ticketId, body ?? {});
  }

  @Post('listings/:listingId/reserve')
  @HttpCode(200)
  reserve(@Param('id') id: string, @Param('listingId') listingId: string) {
    return this.svc.reserve(id, listingId);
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

  @Post('listings')
  @HttpCode(200)
  listing(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.svc.postListing(id, body ?? {});
  }

  @Post('service/:bookingId/status')
  @HttpCode(200)
  bookingStatus(@Param('id') id: string, @Param('bookingId') bookingId: string, @Body() body: { status?: unknown }) {
    return this.svc.setBookingStatus(id, bookingId, body ?? {});
  }

  @Post('listings/:listingId/sold')
  @HttpCode(200)
  sold(@Param('id') id: string, @Param('listingId') listingId: string) {
    return this.svc.markSold(id, listingId);
  }
}

@Controller('grab')
export class GrabController {
  constructor(@Inject(Ev360Service) private readonly svc: Ev360Service) {}

  @Get()
  view() {
    return this.svc.grabView();
  }

  @Post('support/:ticketId/reply')
  @HttpCode(200)
  reply(@Param('ticketId') ticketId: string, @Body() body: Record<string, unknown>) {
    return this.svc.replyTicket(ticketId, body ?? {});
  }

  @Post('missions')
  @HttpCode(200)
  mission(@Body() body: Record<string, unknown>) {
    return this.svc.createMission(body ?? {});
  }

  @Post('listings/:listingId/certify')
  @HttpCode(200)
  certify(@Param('listingId') listingId: string, @Body() body: { approve?: unknown }) {
    return this.svc.certify(listingId, body ?? {});
  }
}
