import { Body, Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { ReferralDto } from './referrals.dto.js';
import { ReferralsService } from './referrals.service.js';

@Role('driver')
@ApiTags('Referrals')
@Controller('driver')
export class ReferralsController {
  constructor(@Inject(ReferralsService) private readonly service: ReferralsService) {}

  @Post('referrals')
  @HttpCode(200)
  @View('TrialView')
  refer(@Actor() id: string, @Body() body: ReferralDto) {
    return this.service.refer(id, body.code);
  }
}
