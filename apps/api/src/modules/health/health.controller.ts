import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { PublicRoute } from '../../common/access.js';
import { demoEnabled, SCHEMA_VERSION } from '../../store.js';

@PublicRoute()
@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['ok', 'demo', 'version'],
      properties: { ok: { type: 'boolean' }, demo: { type: 'boolean' }, version: { type: 'integer' } },
    },
  })
  health() {
    return { ok: true, demo: demoEnabled(), version: SCHEMA_VERSION };
  }
}
