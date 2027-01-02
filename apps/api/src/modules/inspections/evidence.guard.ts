import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../../common/access.js';
import { STORE, SupabaseStore, demoEnabled, type Store } from '../../store.js';

export const PHOTO_LIMIT = 2 * 1024 * 1024;

/** Check the dealer's own inspection before buffering multipart data or issuing a read link. */
@Injectable()
export class EvidenceAccess implements CanActivate {
  constructor(@Inject(STORE) private readonly store: Store) {}

  async canActivate(context: ExecutionContext) {
    if (demoEnabled() || !(this.store instanceof SupabaseStore)) throw new NotFoundException();
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const requestId = request.params.requestId;
    if (!request.actorId || typeof requestId !== 'string' || requestId.length > 128)
      throw new NotFoundException();
    if (Number(request.headers['content-length']) > PHOTO_LIMIT + 65536) throw new PayloadTooLargeException();
    const inspection = this.store.sb
      .from('inspections')
      .select('request_id,requests!inner(status,trade_in)')
      .eq('request_id', requestId)
      .eq('dealer_id', request.actorId)
      .eq('requests.trade_in', true);
    if (request.method === 'POST') inspection.eq('requests.status', 'open');
    const { data, error } = await inspection.maybeSingle();
    if (error) throw new ServiceUnavailableException();
    if (!data) throw new NotFoundException();
    return true;
  }
}
