import { Body, Controller, Get, Headers, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PublicRoute } from '../../common/access.js';
import { View } from '../../common/view.js';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service } from '../../ev360.service.js';
import { AuthService } from './auth.service.js';
import { AuthorizationDto, ExchangeDto, SignInDto } from './session.dto.js';

const tokenSchema = { type: 'object', required: ['token'], properties: { token: { type: 'string' } } };

@ApiTags('Demo host')
@PublicRoute()
@Controller('host/drivers')
export class HostController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
  ) {}

  @Get()
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          type: { type: 'string' },
          old_vehicle: { type: 'string' },
        },
      },
    },
  })
  drivers() {
    this.auth.requireDemo();
    return this.journey.hostDrivers();
  }

  @Get(':id')
  @View('HostHome')
  home(@Param('id') id: string) {
    this.auth.requireDemo();
    return this.journey.hostHome(id);
  }

  /** Demonstration only: the same invented driver from the beginning. */
  @Post(':id/restart')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @HttpCode(200)
  @View('HostHome')
  async restart(@Param('id') id: string) {
    this.auth.requireDemo();
    await this.db.call('restart_test_driver', { p_driver: id });
    return this.journey.hostHome(id);
  }

  @Post(':id/authorize')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @HttpCode(200)
  @ApiOkResponse({ schema: { type: 'object', properties: { code: { type: 'string' } } } })
  authorize(@Param('id') id: string, @Body() body: AuthorizationDto) {
    return this.auth.authorize(id, body.scopes);
  }
}

@ApiTags('Sessions')
@PublicRoute()
@Throttle({ default: { limit: 15, ttl: 60_000 } })
@Controller('session')
export class SessionController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post()
  @HttpCode(200)
  @ApiOkResponse({ schema: tokenSchema, description: 'Exchange a one-use demo authorization code.' })
  exchange(@Body() body: ExchangeDto) {
    return this.auth.exchange(body.code);
  }

  @Post('sign-in')
  @HttpCode(200)
  @ApiOkResponse({ schema: tokenSchema })
  signIn(@Body() body: SignInDto) {
    return this.auth.signIn(body);
  }

  @Post('sign-out')
  @HttpCode(200)
  @ApiOkResponse({ schema: { type: 'object', required: ['ok'], properties: { ok: { type: 'boolean' } } } })
  signOut(@Headers('authorization') authorization?: string) {
    return this.auth.signOut(authorization);
  }
}
