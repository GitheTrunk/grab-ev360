import type { ExpoConfig } from 'expo/config';

// Development builds can coexist with staging or a store installation.
const variant = process.env.EV360_MOBILE_VARIANT ?? 'development';
if (!['development', 'staging', 'production'].includes(variant)) {
  throw new Error('Use development, staging or production for EV360_MOBILE_VARIANT.');
}
const local = variant === 'development';
const staging = variant === 'staging';
const packageId = process.env.EV360_ANDROID_PACKAGE || (local ? 'dev.ev360.concept' : undefined);
const bundleId = process.env.EV360_IOS_BUNDLE_ID || (local ? 'dev.ev360.concept' : undefined);
if (!packageId || !bundleId) {
  throw new Error('Set EV360_ANDROID_PACKAGE and EV360_IOS_BUNDLE_ID for this mobile environment.');
}
if (!local) {
  const base = new URL(process.env.EXPO_PUBLIC_API_URL || 'about:blank');
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || /\/v1\/?$/.test(base.pathname)) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the HTTPS API base without credentials or /v1.');
  }
  if (process.env.EXPO_PUBLIC_AUTH_MODE !== 'supabase') {
    throw new Error('Set EXPO_PUBLIC_AUTH_MODE=supabase for staging and production.');
  }
}

const config: ExpoConfig = {
  name: local ? 'Grab EV360 Dev' : staging ? 'Grab EV360 Staging' : 'Grab EV360',
  slug: 'grab-ev360',
  version: '0.2.0',
  scheme: local ? 'ev360-dev' : staging ? 'ev360-staging' : 'ev360',
  icon: './src/assets/icon-512.png',
  userInterfaceStyle: 'light',
  ios: { supportsTablet: true, bundleIdentifier: bundleId },
  android: { softwareKeyboardLayoutMode: 'resize', package: packageId },
  plugins: ['expo-router', 'expo-secure-store', 'expo-font'],
  experiments: { typedRoutes: true },
};

export default config;
