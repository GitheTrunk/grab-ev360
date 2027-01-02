import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role, InspectionWrite } from '../../common/access.js';
import { View } from '../../common/view.js';
import { InspectionDto } from './inspections.dto.js';
import { InspectionsService } from './inspections.service.js';

@Role('dealer')
@ApiTags('Inspections')
@Controller('dealer')
export class InspectionsController {
  constructor(@Inject(InspectionsService) private readonly service: InspectionsService) {}

  @InspectionWrite()
  @Post('requests/:requestId/inspection')
  @HttpCode(200)
  @View('InventoryView')
  inspect(@Actor() id: string, @Param('requestId') requestId: string, @Body() body: InspectionDto) {
    return this.service.inspect(id, requestId, body);
  }
}
