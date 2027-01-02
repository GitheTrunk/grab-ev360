import { Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Actor, Role } from '../../common/access.js';
import { View } from '../../common/view.js';
import { UnitDto } from './inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@Role('dealer')
@ApiTags('Inventory')
@Controller('dealer')
export class InventoryController {
  constructor(@Inject(InventoryService) private readonly service: InventoryService) {}

  @Get('inventory')
  @View('InventoryView')
  inventory(@Actor() id: string) {
    return this.service.inventory(id);
  }

  @Post('inventory')
  @HttpCode(200)
  @View('InventoryView')
  addUnit(@Actor() id: string, @Body() body: UnitDto) {
    return this.service.addUnit(id, body);
  }
}
