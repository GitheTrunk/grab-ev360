import { applyDecorators, createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { DealerRole } from '@ev360/contracts';
import type { Request } from 'express';

export type AccountRole = 'driver' | 'dealer' | 'admin';
export const INSPECTION_WRITE = Symbol('inspection write');
export const InspectionWrite = () => SetMetadata(INSPECTION_WRITE, true);
export const ACCESS = Symbol('required role');
export const Role = (role: AccountRole) => applyDecorators(SetMetadata(ACCESS, role), ApiBearerAuth());
export const PublicRoute = () => SetMetadata(ACCESS, 'public');

export interface AuthenticatedRequest extends Request {
  actorId: string;
  dealerRole?: DealerRole;
}

/** Set exclusively by AccessGuard after checking the session and role. */
export const Actor = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  context.switchToHttp().getRequest<AuthenticatedRequest>().actorId,
);
