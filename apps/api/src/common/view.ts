import { applyDecorators, type CallHandler, type ExecutionContext, Injectable, type NestInterceptor, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import type { DealerView } from '@ev360/contracts';
import { map } from 'rxjs';
import type { AuthenticatedRequest } from './access.js';

/** Permissions belong to the authenticated membership, even when two users share a dealership. */
@Injectable()
class DealerViewAccess implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler<DealerView>) {
    const { dealerRole } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    return next.handle().pipe(map(view => ({ ...view, dealerRole })));
  }
}

export function View(name: string) {
  const schema = ApiOkResponse({ schema: { $ref: '#/components/schemas/' + name } });
  return name === 'DealerView' ? applyDecorators(schema, UseInterceptors(DealerViewAccess)) : schema;
}
