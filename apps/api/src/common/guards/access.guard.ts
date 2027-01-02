import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from '../../modules/auth/auth.service.js';
import { ACCESS, INSPECTION_WRITE, type AccountRole, type AuthenticatedRequest } from '../access.js';

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const role = this.reflector.getAllAndOverride<AccountRole | 'public'>(ACCESS, [context.getHandler(), context.getClass()]);
    if (role === 'public') return true;
    if (!role) throw new ForbiddenException();
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const actor = await this.auth.authenticate(role, request.headers.authorization);
    request.actorId = actor.id;
    if (role === 'dealer') {
      request.dealerRole = actor.dealerRole;
      const reading = request.method === 'GET' || request.method === 'HEAD';
      const inspecting = actor.dealerRole === 'inspector' && this.reflector.get<boolean>(INSPECTION_WRITE, context.getHandler());
      if (!reading && actor.dealerRole !== 'manager' && !inspecting) {
        throw new ForbiddenException('Dealer permission required');
      }
    }
    return true;
  }
}
