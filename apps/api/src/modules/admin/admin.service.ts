import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service } from '../../ev360.service.js';
import { hashPassword, makePassword } from '../../passwords.js';
import { demoEnabled, STORE, type Store, SupabaseStore } from '../../store.js';
import type { CreateDealerDto, UpdateUserDto } from './admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
    @Inject(STORE) private readonly store: Store,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
  ) {}

  async createDealer(actor: string, input: CreateDealerDto) {
    const demo = demoEnabled();
    const { dealerId, name, area, types, phone, address, kind, papersChecked } = input;
    const wrongFields = dealerId
      ? name || area || types || phone || address || kind || papersChecked
      : !name || !area || !types;
    if (wrongFields || (demo && (input.authUserId || input.email || dealerId)))
      throw new BadRequestException('Check the dealer details');
    const authUserId = demo ? undefined : await this.confirmedAccount(input);
    if (authUserId && actor === authUserId) throw new ForbiddenException('This account cannot be changed');
    const password = demo ? makePassword() : undefined;
    const code = await this.db.call<string>('admin_create_dealer', {
      p_actor: actor,
      p_name: name?.trim() ?? null,
      p_area: area?.trim() ?? null,
      p_types: types ?? null,
      p_dealer_role: input.dealerRole,
      p_auth_user_id: authUserId ?? null,
      p_dealer_id: dealerId ?? null,
      p_hash: password ? await hashPassword(password) : null,
    });
    if (!dealerId && (phone || address || kind || papersChecked)) {
      await this.store.update('dealers', code, {
        ...(phone && { phone: phone.trim() }),
        ...(address && { address: address.trim() }),
        ...(kind && { kind }),
        ...(papersChecked && { papers_checked_at: new Date().toISOString() }),
      });
    }
    return { code, password, admin: await this.journey.adminView() };
  }

  /**
   * Never create, reset or send credentials for a hosted identity. Only link a confirmed Auth
   * account. The database refuses an account that already has a profile.
   */
  private async confirmedAccount({ authUserId, email }: CreateDealerDto) {
    const unavailable = 'Choose an available confirmed account';
    if (!authUserId === !email || !(this.store instanceof SupabaseStore))
      throw new BadRequestException(unavailable);
    const { admin } = this.store.sb.auth;
    let user;
    if (authUserId) {
      const { data, error } = await admin.getUserById(authUserId);
      if (error && error.status !== 404) throw new ServiceUnavailableException();
      user = data.user?.id === authUserId ? data.user : undefined;
    } else {
      // Supabase Auth has no search by email, so read its list page by page.
      const wanted = email!.trim().toLowerCase();
      for (let page = 1; !user; page++) {
        const { data, error } = await admin.listUsers({ page, perPage: 1000 });
        if (error) throw new ServiceUnavailableException();
        user = data.users.find((x) => x.email?.toLowerCase() === wanted);
        if (data.users.length < 1000) break;
      }
    }
    if (!user?.email_confirmed_at) throw new ConflictException(unavailable);
    return user.id;
  }

  async updateUser(actor: string, user: string, input: UpdateUserDto) {
    const demo = demoEnabled();
    if (user === actor) throw new ForbiddenException('This account cannot be changed');
    if (demo ? !/^[a-zA-Z0-9_-]{1,128}$/.test(user) : !isUUID(user))
      throw new BadRequestException('This account cannot be changed');
    if (input.active === undefined && input.dealerRole === undefined)
      throw new BadRequestException('Choose a permission or active status');
    await this.db.call('admin_update_user', {
      p_actor: actor,
      p_user: user,
      p_active: input.active ?? null,
      p_dealer_role: input.dealerRole ?? null,
      p_demo: demo,
    });
    return this.journey.adminView();
  }
}
