export function releaseOrigin(value) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || value.replace(/\/$/, '') !== url.origin) {
    throw new Error('Set the public API URL to a bare HTTPS origin without credentials, path or query.');
  }
  return url.origin;
}

export function releaseEnvironment(target, source) {
  if (!['staging', 'production'].includes(target)) throw new Error('Choose staging or production.');
  const api = releaseOrigin(source.VITE_API_URL);
  if (releaseOrigin(source.EXPO_PUBLIC_API_URL) !== api) {
    throw new Error('Web and mobile must point to the same API for this release.');
  }
  const android = source.EV360_ANDROID_PACKAGE;
  const ios = source.EV360_IOS_BUNDLE_ID;
  if (
    !android ||
    !/^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/.test(android) ||
    !ios ||
    !/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(ios)
  ) {
    throw new Error('Set valid EV360_ANDROID_PACKAGE and EV360_IOS_BUNDLE_ID values for the target.');
  }

  // Start with OS paths needed by pnpm and its child processes. Keep server settings out of builds.
  const os =
    /^(path|pathext|systemroot|comspec|windir|temp|tmp|tmpdir|home|userprofile|appdata|localappdata|ci|lang|pnpm_home|corepack_home)$/i;
  return {
    ...Object.fromEntries(Object.entries(source).filter(([key]) => os.test(key))),
    VITE_API_URL: api,
    VITE_DEPLOY_ENV: target,
    EXPO_PUBLIC_API_URL: api,
    EXPO_PUBLIC_AUTH_MODE: 'supabase',
    EV360_MOBILE_VARIANT: target,
    EV360_ANDROID_PACKAGE: android,
    EV360_IOS_BUNDLE_ID: ios,
    EXPO_NO_DOTENV: '1',
    EXPO_NO_TELEMETRY: '1',
    TURBO_TELEMETRY_DISABLED: '1',
  };
}
