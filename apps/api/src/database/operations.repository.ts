import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { STORE, type Store, SupabaseStore } from '../store.js';

type Operation =
  | 'admin_create_dealer'
  | 'admin_update_user'
  | 'inventory'
  | 'add_unit'
  | 'inspect'
  | 'trials'
  | 'book_trial'
  | 'refer'
  | 'decline_offer'
  | 'simulate_payment'
  | 'send_trade_in'
  | 'book_visit'
  | 'close_time'
  | 'move_visit'
  | 'cancel_trial'
  | 'hold_payment'
  | 'book_pickup'
  | 'receive_ev'
  | 'refund'
  | 'pay_early'
  | 'restart_test_driver';

@Injectable()
export class OperationsRepository {
  constructor(@Inject(STORE) private readonly store: Store) {}

  async call<T>(operation: Operation, args: Record<string, unknown>): Promise<T> {
    if (!(this.store instanceof SupabaseStore)) throw new ServiceUnavailableException();
    const { data, error } = await this.store.sb.rpc('ev360_' + operation, args);
    if (error?.code === '23P01') throw new ConflictException('This time is already booked');
    if (error?.code === '23505') throw new ConflictException('Already recorded');
    if (error) throw new ServiceUnavailableException();
    if (!data && operation === 'admin_create_dealer')
      throw new ConflictException('Choose an available confirmed account');
    if (!data && operation === 'admin_update_user')
      throw new ConflictException('This account cannot be changed');
    if (data === null || data === false) throw new NotFoundException('No matching record');
    return data as T;
  }
}
