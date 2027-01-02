import type {
  AssistantAnswer,
  AssistantInput,
  AssistantState,
  DealerView,
  DeclineReason,
  DriverView,
  HostHome,
  InventoryView,
  Role,
  SignInInput,
  AdminAccount,
  AdminView,
  CreatedDealer,
  CreateDealerInput,
  UpdateUserInput,
  TrialView,
  VType,
  DetailsInput,
  OfferInput,
  DriverOffer,
  DealerContactInput,
  DealerDesk,
  DealerTimes,
  EvInput,
  PlanInput,
  VisitKind,
  AdminReport,
  EnergyInput,
  ProductInput,
  ProductSample,
  ProductTest,
  ProductVersion,
} from '@ev360/contracts';

export class NoSession extends Error {}

interface ClientConfig {
  baseUrl: string;
  token: (role: Role) => string | null;
  onUnauthorized?: (role: Role) => void;
}

function idPath(id: string) {
  if (!id || id === '.' || id === '..') throw new Error('Invalid resource id');
  return encodeURIComponent(id);
}

export function createClient(config: ClientConfig) {
  const base = config.baseUrl.replace(/\/+$/, '') + '/v1';

  async function request<T>(
    role: Role | null,
    path: string,
    method = 'GET',
    data?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const token = role && config.token(role);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const upload = typeof FormData !== 'undefined' && data instanceof FormData;
    if (method !== 'GET' && !upload) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method,
      headers,
      signal,
      body: method === 'GET' ? undefined : upload ? data : JSON.stringify(data ?? {}),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(`The API did not answer (${response.status}). Check that it is running.`);
    }
    const body = await response.json();
    const revoked = response.status === 403 && ['Forbidden', 'Forbidden resource'].includes(body?.message);
    if (response.status === 401 || revoked) {
      if (role && config.token(role) === token) config.onUnauthorized?.(role);
      throw new NoSession(body?.message);
    }
    if (!response.ok) throw new Error(body?.message ?? `Request failed (${response.status})`);
    return body as T;
  }

  return {
    health: (signal?: AbortSignal) =>
      request<{ ok: boolean; demo: boolean; version?: number }>(null, '/health', 'GET', undefined, signal),
    hostDrivers: (signal?: AbortSignal) =>
      request<{ id: string; name: string; type: VType; old_vehicle: string }[]>(
        null,
        '/host/drivers',
        'GET',
        undefined,
        signal,
      ),
    hostHome: (id: string, signal?: AbortSignal) =>
      request<HostHome>(null, '/host/drivers/' + idPath(id), 'GET', undefined, signal),
    hostAuthorize: (id: string, scopes: readonly string[]) =>
      request<{ code: string }>(null, '/host/drivers/' + idPath(id) + '/authorize', 'POST', { scopes }),
    hostRestart: (id: string) => request<HostHome>(null, '/host/drivers/' + idPath(id) + '/restart', 'POST'),
    startSession: (code: string) => request<{ token: string }>(null, '/session', 'POST', { code }),
    signOut: (role: Role) => request<{ ok: boolean }>(role, '/session/sign-out', 'POST'),
    signIn: (data: SignInInput) => request<{ token: string }>(null, '/session/sign-in', 'POST', data),

    driver: (signal?: AbortSignal) => request<DriverView>('driver', '/driver', 'GET', undefined, signal),
    setDetails: (data: DetailsInput) => request<DriverView>('driver', '/driver/details', 'POST', data),
    requestOffers: (evId: string, productId?: string) =>
      request<DriverView>('driver', '/driver/request', 'POST', { evId, productId }),
    cancelRequest: () => request<DriverView>('driver', '/driver/request/cancel', 'POST'),
    acceptOffer: (offerId: string, reviewed?: Pick<DriverOffer, 'price' | 'tradein_value' | 'months'>) =>
      request<DriverView>(
        'driver',
        '/driver/offers/' + idPath(offerId) + '/accept',
        'POST',
        reviewed && { price: reviewed.price, tradein_value: reviewed.tradein_value, months: reviewed.months },
      ),
    declineOffer: (offerId: string) =>
      request<DriverView>('driver', '/driver/offers/' + idPath(offerId) + '/decline', 'POST'),
    proposeHandover: (at: string) => request<DriverView>('driver', '/driver/handover', 'POST', { at }),
    trials: (signal?: AbortSignal) =>
      request<TrialView>('driver', '/driver/trials', 'GET', undefined, signal),
    bookTrial: (unitId: string, start: string, end: string) =>
      request<TrialView>('driver', '/driver/trials', 'POST', { unitId, start, end }),
    refer: (code: string) => request<TrialView>('driver', '/driver/referrals', 'POST', { code }),
    simulatePayment: (n: number, method: 'pin' | 'khqr', pin?: string) =>
      request<DriverView>('driver', '/driver/payments/simulate', 'POST', { n, method, pin }),

    assistant: (signal?: AbortSignal) =>
      request<AssistantState>('driver', '/driver/assistant', 'GET', undefined, signal),
    askAssistant: (data: AssistantInput) =>
      request<AssistantAnswer>('driver', '/driver/assistant', 'POST', data),

    places: (query: { kind: VisitKind; evId?: string; productId?: string }, signal?: AbortSignal) =>
      request<DealerTimes[]>(
        'driver',
        '/driver/places?' + new URLSearchParams(Object.entries(query).filter(([, value]) => value)),
        'GET',
        undefined,
        signal,
      ),
    sendTradeIn: (data: { evId: string; productId: string; months: number; timeId: string }) =>
      request<DriverView>('driver', '/driver/trade-in', 'POST', data),
    payFirst: (data: { method: 'pin' | 'khqr'; pin?: string }) =>
      request<DriverView>('driver', '/driver/first-payment', 'POST', data),
    bookPickup: (timeId: string) => request<DriverView>('driver', '/driver/pickup', 'POST', { timeId }),
    receiveEv: () => request<DriverView>('driver', '/driver/received', 'POST'),
    reportProblem: (text: string) => request<DriverView>('driver', '/driver/problem', 'POST', { text }),
    refund: () => request<DriverView>('driver', '/driver/refund', 'POST'),
    payEarly: (data: { amount: number; method: 'pin' | 'khqr'; pin?: string }) =>
      request<DriverView>('driver', '/driver/loan/early', 'POST', data),
    settle: (data: { amount: number; method: 'pin' | 'khqr'; pin?: string }) =>
      request<DriverView>('driver', '/driver/loan/settle', 'POST', data),
    moreTime: (n: number) => request<DriverView>('driver', '/driver/loan/more-time', 'POST', { n }),
    setDaily: (data: { on: boolean; pin?: string }) =>
      request<DriverView>('driver', '/driver/loan/daily', 'POST', data),
    sampleDay: () => request<DriverView>('driver', '/driver/loan/daily/sample-day', 'POST'),
    bookRepair: (data: { timeId: string; problem: string }) =>
      request<DriverView>('driver', '/driver/repairs', 'POST', data),

    desk: (signal?: AbortSignal) => request<DealerDesk>('dealer', '/dealer/desk', 'GET', undefined, signal),
    openTime: (at: string) => request<DealerDesk>('dealer', '/dealer/times', 'POST', { at }),
    closeTime: (id: string) => request<DealerDesk>('dealer', '/dealer/times/' + idPath(id), 'DELETE'),
    finishVisit: (id: string) => request<DealerDesk>('dealer', `/dealer/visits/${idPath(id)}/done`, 'POST'),
    moveVisit: (id: string, timeId: string) =>
      request<DealerDesk>('dealer', `/dealer/visits/${idPath(id)}/move`, 'POST', { timeId }),
    cancelTrial: (id: string) => request<DealerDesk>('dealer', `/dealer/trials/${idPath(id)}/cancel`, 'POST'),
    saveContact: (data: DealerContactInput) => request<DealerDesk>('dealer', '/dealer/place', 'PATCH', data),
    checkVehicle: (requestId: string, value: number) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/check`, 'POST', { value }),
    evReady: (requestId: string) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/ready`, 'POST'),
    saveEv: (data: EvInput, id?: string) =>
      request<DealerDesk>(
        'dealer',
        '/dealer/evs' + (id ? '/' + idPath(id) : ''),
        id ? 'PATCH' : 'POST',
        data,
      ),
    savePlan: (data: PlanInput, id?: string) =>
      request<DealerDesk>(
        'dealer',
        '/dealer/plans' + (id ? '/' + idPath(id) : ''),
        id ? 'PATCH' : 'POST',
        data,
      ),

    report: (query: { from?: string; to?: string; type?: VType }, signal?: AbortSignal) =>
      request<AdminReport>(
        'admin',
        '/admin/report?' + new URLSearchParams(Object.entries(query).filter(([, value]) => value)),
        'GET',
        undefined,
        signal,
      ),
    setEnergy: (data: EnergyInput) => request<AdminView>('admin', '/admin/energy', 'PATCH', data),
    saveProduct: (data: Partial<ProductInput>, id?: string) =>
      request<AdminView>(
        'admin',
        '/admin/products' + (id ? '/' + idPath(id) : ''),
        id ? 'PATCH' : 'POST',
        data,
      ),
    archiveProduct: (id: string, archive: boolean) =>
      request<AdminView>('admin', `/admin/products/${idPath(id)}/${archive ? 'archive' : 'restore'}`, 'POST'),
    productVersions: (id: string, signal?: AbortSignal) =>
      request<ProductVersion[]>('admin', `/admin/products/${idPath(id)}/versions`, 'GET', undefined, signal),
    testProduct: (product: ProductInput, sample: ProductSample) =>
      request<ProductTest>('admin', '/admin/products/test', 'POST', { product, sample }),
    approvePlan: (id: string) => request<AdminView>('admin', `/admin/plans/${idPath(id)}/approve`, 'POST'),
    sendBackPlan: (id: string, note: string) =>
      request<AdminView>('admin', `/admin/plans/${idPath(id)}/send-back`, 'POST', { note }),

    inventory: (signal?: AbortSignal) =>
      request<InventoryView>('dealer', '/dealer/inventory', 'GET', undefined, signal),
    addUnit: (evId: string, serial: string) =>
      request<InventoryView>('dealer', '/dealer/inventory', 'POST', { evId, serial }),
    inspect: (requestId: string, value: number, notes: string) =>
      request<InventoryView>('dealer', '/dealer/requests/' + idPath(requestId) + '/inspection', 'POST', {
        value,
        notes,
      }),
    uploadEvidence: (requestId: string, photo: Blob) => {
      const form = new FormData();
      form.append('photo', photo, photo.type === 'image/png' ? 'inspection.png' : 'inspection.jpg');
      return request<{ stored: true }>(
        'dealer',
        '/dealer/requests/' + idPath(requestId) + '/inspection/evidence',
        'POST',
        form,
      );
    },
    evidence: (requestId: string, signal?: AbortSignal) =>
      request<{ url: string; expiresIn: number }>(
        'dealer',
        '/dealer/requests/' + idPath(requestId) + '/inspection/evidence',
        'GET',
        undefined,
        signal,
      ),
    dealer: (signal?: AbortSignal) => request<DealerView>('dealer', '/dealer', 'GET', undefined, signal),
    sendOffer: (data: OfferInput) => request<DealerView>('dealer', '/dealer/offers', 'POST', data),
    declineRequest: (requestId: string, data: { reason: DeclineReason; note: string }) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/decline`, 'POST', data),
    recordPayment: (requestId: string, n: number) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/payments`, 'POST', { n }),
    confirmHandover: (requestId: string, at: string) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/confirm`, 'POST', { at }),
    completeHandover: (requestId: string) =>
      request<DealerView>('dealer', `/dealer/requests/${idPath(requestId)}/complete`, 'POST'),

    adminAccount: (signal?: AbortSignal) =>
      request<AdminAccount>('admin', '/admin/me', 'GET', undefined, signal),
    admin: (signal?: AbortSignal) => request<AdminView>('admin', '/admin', 'GET', undefined, signal),
    createDealer: (data: CreateDealerInput) =>
      request<CreatedDealer>('admin', '/admin/dealers', 'POST', data),
    updateUser: (id: string, data: UpdateUserInput) =>
      request<AdminView>('admin', `/admin/users/${idPath(id)}`, 'PATCH', data),
    enableDealer: (id: string) => request<AdminView>('admin', `/admin/dealers/${idPath(id)}/enable`, 'POST'),
    editEv: (id: string, data: { stock?: number; price?: number }) =>
      request<AdminView>('admin', `/admin/evs/${idPath(id)}`, 'PATCH', data),
    newDealerPassword: (id: string) =>
      request<{ code: string; password: string; admin: AdminView }>(
        'admin',
        `/admin/dealers/${idPath(id)}/password`,
        'POST',
      ),
    blockDealer: (id: string) => request<AdminView>('admin', `/admin/dealers/${idPath(id)}/block`, 'POST'),
  };
}
