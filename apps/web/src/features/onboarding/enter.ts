import { api } from '@/api';
import { session } from '@/host/bridge';

const scopes = ['profile', 'vehicle', 'trips', 'earnings'] as const;

/** Exchange the driver's consent code without exposing it in a URL. */
export async function enter(driverId: string) {
  const { code } = await api.hostAuthorize(driverId, scopes);
  const { token } = await api.startSession(code);
  session.start(token, driverId);
}
