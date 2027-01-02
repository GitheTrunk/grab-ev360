import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { NotoSansKhmer_400Regular } from '@expo-google-fonts/noto-sans-khmer/400Regular';
import { NotoSansKhmer_700Bold } from '@expo-google-fonts/noto-sans-khmer/700Bold';
import { DriverProvider, useSession } from '@/services/DriverProvider';
import { Locale, type Language } from '@/locales/locale';

function Routes() {
  const { screen } = useSession();
  if (screen === 'loading') return <ActivityIndicator style={{ flex: 1 }} />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={screen === 'sign-in'}>
        <Stack.Screen name="(auth)/sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={screen === 'onboarding'}>
        <Stack.Screen name="(onboarding)/details" />
      </Stack.Protected>
      <Stack.Protected guard={screen === 'tabs'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="vehicle/[id]" />
        <Stack.Screen name="trade-in" />
        <Stack.Screen name="offers" />
        <Stack.Screen name="handover" />
        <Stack.Screen name="payments" />
        <Stack.Screen name="trials" />
        <Stack.Screen name="referrals" />
      </Stack.Protected>
    </Stack>
  );
}

export default function Layout() {
  const [language, setLanguage] = useState<Language>('en');
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_700Bold, NotoSansKhmer_400Regular, NotoSansKhmer_700Bold });
  if (!loaded && !error) return <ActivityIndicator style={{ flex: 1 }} />;
  const toggle = () => setLanguage(current => current === 'en' ? 'km' : 'en');
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Locale.Provider value={{ language, toggle }}>
        <DriverProvider><Routes /></DriverProvider>
      </Locale.Provider>
    </SafeAreaProvider>
  );
}
