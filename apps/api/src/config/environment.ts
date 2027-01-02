import { existsSync } from 'node:fs';

/** The server selects its profile before reading any local file. */
export function environmentFile(env: NodeJS.ProcessEnv) {
  const profile = env.EV360_ENV ?? (env.NODE_ENV === 'production' ? 'production' : 'development');
  if (!['development', 'staging', 'production'].includes(profile)) {
    throw new Error('Unknown EV360_ENV');
  }
  if (profile === 'development' && env.NODE_ENV === 'production') {
    throw new Error('A production process cannot use development settings.');
  }
  return profile === 'development' ? '.env' : '.env.' + profile;
}

export function validateEnvironment(env: NodeJS.ProcessEnv) {
  const path = environmentFile(env);
  if (path !== '.env') {
    if (env.EV360_DEMO === 'true' || env.EV360_LOCAL_DB || env.ADMIN_PASSWORD || env.DEALER_PASSWORD || env.DRIVER_PASSWORD || env.SESSION_SECRET) {
      throw new Error('Remove local demo settings from staging and production.');
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.WEB_ORIGIN) {
      throw new Error('Configure Supabase and WEB_ORIGIN for this deployment.');
    }
    env.NODE_ENV = 'production';
  }
}

export function loadEnvironment() {
  const file = environmentFile(process.env);
  if (existsSync(file)) process.loadEnvFile(file);
  if (environmentFile(process.env) !== file) throw new Error('Select EV360_ENV before starting the API.');
  validateEnvironment(process.env);
}
