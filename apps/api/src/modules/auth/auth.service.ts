import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import type { AdminAccount, DealerRole } from '@ev360/contracts';
import type { AccountRole } from '../../common/access.js';
import { Ev360Service } from '../../ev360.service.js';
import { driverFrom, endSession, issueCode, redeem, SCOPES } from '../../session.js';
import { demoEnabled, STORE, type Store, SupabaseStore } from '../../store.js';
import type { SignInDto } from './session.dto.js';

interface Principal {
  id: string;
  dealerRole?: DealerRole;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
  ) {}

  requireDemo() {
    if (!demoEnabled()) throw new NotFoundException();
  }

  async authorize(driverId: string, scopes: string[]) {
    this.requireDemo();
    if (!SCOPES.every((scope) => scopes.includes(scope)))
      throw new ForbiddenException('EV360 needs this data to work out a plan');
    const { driver } = await this.journey.hostHome(driverId);
    return { code: issueCode(driver.id) };
  }

  exchange(code: string) {
    this.requireDemo();
    return redeem(code);
  }

  async signIn(body: SignInDto) {
    if (demoEnabled()) return this.journey.signIn(body);
    if (!body.code) throw new UnauthorizedException('Wrong code or password');

    // A sign-in mutates the client's current session. Keep it isolated from the privileged database client.
    const login = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await login.auth.signInWithPassword({
      email: body.code.trim(),
      password: body.password,
    });
    if (error || !data.session) throw new UnauthorizedException('Wrong code or password');
    await this.resolveProfile(data.user.id, body.role);
    return { token: data.session.access_token };
  }

  /** Ends this session on the server, so a copy of the token stops working too. Always the same answer. */
  async signOut(authorization?: string) {
    if (demoEnabled()) endSession(authorization);
    else {
      const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
      // Supabase refuses a token that is already over. Then there is nothing to end.
      if (token)
        await this.backend()
          .auth.admin.signOut(token, 'local')
          .catch(() => undefined);
    }
    return { ok: true };
  }

  async authenticate(role: AccountRole, authorization?: string): Promise<Principal> {
    const token = authorization?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Sign in first');
    if (demoEnabled()) {
      if (role === 'driver') {
        const id = driverFrom(authorization);
        const [driver] = await this.store.all('drivers', { id });
        if (!driver || driver.active === false) throw new ForbiddenException();
        return { id };
      }
      if (role === 'dealer') return this.journey.demoDealer(authorization);
      this.journey.assertAdmin(authorization);
      return { id: 'demo-admin' };
    }
    const { data, error } = await this.backend().auth.getUser(token);
    if (error || !data.user) throw new UnauthorizedException('Sign in first');
    return this.resolveProfile(data.user.id, role);
  }

  /** The name and email in the admin portal's header. Shown only to the person who signed in. */
  async adminAccount(userId: string): Promise<AdminAccount> {
    if (demoEnabled()) return { name: null, email: null };
    const { data, error } = await this.backend().auth.admin.getUserById(userId);
    if (error || !data.user) throw new ServiceUnavailableException();
    const name: unknown = data.user.user_metadata?.full_name;
    return {
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null,
      email: data.user.email ?? null,
    };
  }

  private backend() {
    if (!(this.store instanceof SupabaseStore)) throw new ServiceUnavailableException();
    return this.store.sb;
  }

  /** No role or organization is taken from user-editable metadata or the request body. */
  private async resolveProfile(userId: string, role: AccountRole): Promise<Principal> {
    const sb = this.backend();
    const { data, error } = await sb
      .from('profiles')
      .select('role,driver_id,dealer_id,dealer_role')
      .eq('auth_user_id', userId)
      .eq('active', true)
      .maybeSingle();
    if (error) throw new ServiceUnavailableException();
    if (data?.role !== role) throw new ForbiddenException();
    if (role === 'admin') return { id: userId };
    const id = role === 'driver' ? data.driver_id : data.dealer_id;
    if (typeof id !== 'string' || !id) throw new ForbiddenException();
    if (role === 'dealer') {
      const access = await sb.from('dealer_access').select('active').eq('id', id).maybeSingle();
      if (access.error) throw new ServiceUnavailableException();
      if (access.data?.active === false || !['manager', 'inspector', 'viewer'].includes(data.dealer_role))
        throw new ForbiddenException();
      return { id, dealerRole: data.dealer_role };
    }
    return { id };
  }
}
