import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { TrialDto } from './trials.dto.js';
import { TrialsService } from './trials.service.js';

@Role('driver')
@ApiTags('Trials')
@Controller('driver')
export class TrialsController {
  constructor(@Inject(TrialsService) private readonly service: TrialsService) {}

  @Get('trials')
  @View('TrialView')
  trials(@Actor() id: string) {
    return this.service.trials(id);
  }

  @Post('trials')
  @HttpCode(200)
  @View('TrialView')
  book(@Actor() id: string, @Body() body: TrialDto) {
    return this.service.bookTrial(id, body);
  }
}
