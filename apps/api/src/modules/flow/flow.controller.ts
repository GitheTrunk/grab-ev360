import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { DealerDeskService } from './dealer-desk.service.js';
import { DriverFlowService } from './driver-flow.service.js';
import {
  CheckDto,
  ContactDto,
  DailyDto,
  EvDto,
  MoreTimeDto,
  OpenTimeDto,
  PayDto,
  PayEarlyDto,
  PlacesQuery,
  PlanDto,
  ProblemDto,
  RepairDto,
  SendBackDto,
  TimeDto,
  TradeInDto,
} from './flow.dto.js';

const Paying = () => Throttle({ default: { limit: 20, ttl: 60_000 } });

@Role('driver')
@ApiTags('Trade-in flow')
@Controller('driver')
export class DriverFlowController {
  constructor(@Inject(DriverFlowService) private readonly flow: DriverFlowService) {}

  @Get('places')
  @ApiOkResponse({ schema: { type: 'array', items: { $ref: '#/components/schemas/DealerTimes' } } })
  places(@Actor() id: string, @Query() query: PlacesQuery) {
    return this.flow.places(id, query);
  }

  @Post('trade-in')
  @HttpCode(200)
  @View('DriverView')
  send(@Actor() id: string, @Body() body: TradeInDto) {
    return this.flow.sendTradeIn(id, body);
  }

  @Post('first-payment')
  @Paying()
  @HttpCode(200)
  @View('DriverView')
  payFirst(@Actor() id: string, @Body() body: PayDto) {
    return this.flow.payFirst(id, body);
  }

  @Post('pickup')
  @HttpCode(200)
  @View('DriverView')
  pickup(@Actor() id: string, @Body() body: TimeDto) {
    return this.flow.bookPickup(id, body.timeId);
  }

  @Post('received')
  @HttpCode(200)
  @View('DriverView')
  received(@Actor() id: string) {
    return this.flow.receiveEv(id);
  }

  @Post('problem')
  @HttpCode(200)
  @View('DriverView')
  problem(@Actor() id: string, @Body() body: ProblemDto) {
    return this.flow.reportProblem(id, body);
  }

  @Post('refund')
  @HttpCode(200)
  @View('DriverView')
  refund(@Actor() id: string) {
    return this.flow.refund(id);
  }

  @Post('loan/early')
  @Paying()
  @HttpCode(200)
  @View('DriverView')
  early(@Actor() id: string, @Body() body: PayEarlyDto) {
    return this.flow.payEarly(id, body);
  }

  @Post('loan/settle')
  @Paying()
  @HttpCode(200)
  @View('DriverView')
  settle(@Actor() id: string, @Body() body: PayEarlyDto) {
    return this.flow.settle(id, body);
  }

  @Post('loan/more-time')
  @HttpCode(200)
  @View('DriverView')
  moreTime(@Actor() id: string, @Body() body: MoreTimeDto) {
    return this.flow.moreTime(id, body.n);
  }

  @Post('loan/daily')
  @Paying()
  @HttpCode(200)
  @View('DriverView')
  daily(@Actor() id: string, @Body() body: DailyDto) {
    return this.flow.setDaily(id, body);
  }

  @Post('loan/daily/sample-day')
  @HttpCode(200)
  @View('DriverView')
  sampleDay(@Actor() id: string) {
    return this.flow.sampleDay(id);
  }

  @Post('repairs')
  @HttpCode(200)
  @View('DriverView')
  repair(@Actor() id: string, @Body() body: RepairDto) {
    return this.flow.bookRepair(id, body);
  }
}

@Role('dealer')
@ApiTags('Dealer desk')
@Controller('dealer')
export class DealerDeskController {
  constructor(@Inject(DealerDeskService) private readonly desk: DealerDeskService) {}

  @Get('desk')
  @View('DealerDesk')
  view(@Actor() id: string) {
    return this.desk.desk(id);
  }

  @Post('times')
  @HttpCode(200)
  @View('DealerDesk')
  open(@Actor() id: string, @Body() body: OpenTimeDto) {
    return this.desk.openTime(id, body.at);
  }

  @Delete('times/:timeId')
  @View('DealerDesk')
  close(@Actor() id: string, @Param('timeId') timeId: string) {
    return this.desk.closeTime(id, timeId);
  }

  @Post('visits/:visitId/done')
  @HttpCode(200)
  @View('DealerDesk')
  done(@Actor() id: string, @Param('visitId') visitId: string) {
    return this.desk.finishVisit(id, visitId);
  }

  @Post('visits/:visitId/move')
  @HttpCode(200)
  @View('DealerDesk')
  move(@Actor() id: string, @Param('visitId') visitId: string, @Body() body: TimeDto) {
    return this.desk.moveVisit(id, visitId, body.timeId);
  }

  @Post('trials/:bookingId/cancel')
  @HttpCode(200)
  @View('DealerDesk')
  cancelTrial(@Actor() id: string, @Param('bookingId') bookingId: string) {
    return this.desk.cancelTrial(id, bookingId);
  }

  @Patch('place')
  @View('DealerDesk')
  contact(@Actor() id: string, @Body() body: ContactDto) {
    return this.desk.saveContact(id, body);
  }

  @Post('requests/:requestId/check')
  @HttpCode(200)
  @View('DealerView')
  check(@Actor() id: string, @Param('requestId') requestId: string, @Body() body: CheckDto) {
    return this.desk.check(id, requestId, body.value);
  }

  @Post('requests/:requestId/ready')
  @HttpCode(200)
  @View('DealerView')
  ready(@Actor() id: string, @Param('requestId') requestId: string) {
    return this.desk.ready(id, requestId);
  }

  @Post('evs')
  @HttpCode(200)
  @View('DealerDesk')
  addEv(@Actor() id: string, @Body() body: EvDto) {
    return this.desk.addEv(id, { ...body });
  }

  @Patch('evs/:evId')
  @View('DealerDesk')
  editEv(@Actor() id: string, @Param('evId') evId: string, @Body() body: EvDto) {
    return this.desk.editEv(id, evId, { ...body });
  }

  @Post('plans')
  @HttpCode(200)
  @View('DealerDesk')
  addPlan(@Actor() id: string, @Body() body: PlanDto) {
    return this.desk.savePlan(id, body);
  }

  @Patch('plans/:planId')
  @View('DealerDesk')
  editPlan(@Actor() id: string, @Param('planId') planId: string, @Body() body: PlanDto) {
    return this.desk.savePlan(id, body, planId);
  }
}

@Role('admin')
@ApiTags('Admin')
@Controller('admin/plans')
export class PlanReviewController {
  constructor(@Inject(DealerDeskService) private readonly desk: DealerDeskService) {}

  @Post(':planId/approve')
  @HttpCode(200)
  @View('AdminView')
  approve(@Param('planId') planId: string) {
    return this.desk.answerPlan(planId);
  }

  @Post(':planId/send-back')
  @HttpCode(200)
  @View('AdminView')
  sendBack(@Param('planId') planId: string, @Body() body: SendBackDto) {
    return this.desk.answerPlan(planId, body.note);
  }
}
