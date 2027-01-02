import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { AssistantDto } from './assistant.dto.js';
import { AssistantService } from './assistant.service.js';

@Role('driver')
@ApiTags('Assistant')
@Controller('driver/assistant')
export class AssistantController {
  constructor(@Inject(AssistantService) private readonly service: AssistantService) {}

  @Get()
  @View('AssistantState')
  state() {
    return this.service.state();
  }

  @Post()
  @HttpCode(200)
  @View('AssistantAnswer')
  ask(@Actor() id: string, @Body() body: AssistantDto) {
    return this.service.ask(id, body);
  }
}
