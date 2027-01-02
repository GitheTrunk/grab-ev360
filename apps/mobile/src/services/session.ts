import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// The development web preview holds tokens in memory only.
const key = 'ev360.driver';
const native = Platform.OS !== 'web';

export async function restore(origin: string): Promise<{ token: string; reviewed: boolean } | null> {
  if (!native) return null;
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return null;
  let session;
  try {
    session = JSON.parse(raw);
  } catch {
    await SecureStore.deleteItemAsync(key);
    return null;
  }
  if (session?.origin !== origin || typeof session.token !== 'string' || !session.token) return null;
  return { token: session.token, reviewed: session.reviewed === true };
}

export async function persist(origin: string, token: string | null, reviewed = false) {
  if (!native) return;
  if (!token) return SecureStore.deleteItemAsync(key);
  await SecureStore.setItemAsync(key, JSON.stringify({ origin, token, reviewed }), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
