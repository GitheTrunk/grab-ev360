import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { colors } from '@ev360/design-tokens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { forest } from '@/components/ui';
import { useLocale } from '@/locales/locale';

const icons = {
  home: { ios: 'house', android: 'home', web: 'home' },
  ev: { ios: 'bolt', android: 'bolt', web: 'bolt' },
  applications: { ios: 'doc.text', android: 'description', web: 'description' },
  profile: { ios: 'person', android: 'person', web: 'person' },
} as const;

function icon(name: keyof typeof icons) {
  return ({ focused }: { focused: boolean }) => (
    <SymbolView name={icons[name]} tintColor={focused ? forest : colors.muted} size={23} />
  );
}

export default function TabsLayout() {
  const { t, language } = useLocale();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: forest, tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { height: 62 + insets.bottom, paddingTop: 4 },
      tabBarLabelStyle: {
        fontFamily: language === 'km' ? 'NotoSansKhmer_400Regular' : 'Inter_400Regular',
        fontSize: 12, lineHeight: 23,
      },
      tabBarHideOnKeyboard: true,
    }}>
      <Tabs.Screen name="index" options={{ title: t('Home'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="marketplace" options={{ title: t('EVs'), tabBarIcon: icon('ev') }} />
      <Tabs.Screen name="applications" options={{ title: t('Request'), tabBarIcon: icon('applications') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profile'), tabBarIcon: icon('profile') }} />
    </Tabs>
  );
}
