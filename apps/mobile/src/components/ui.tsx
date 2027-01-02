import { colors, spacing } from '@ev360/design-tokens';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View, type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { VType } from '@ev360/contracts';
import { useLocale } from '@/locales/locale';
import { useSession } from '@/services/DriverProvider';

export const forest = '#006B49';
export const mint = '#E6F5F1';
const photos = {
  '2W': require('@ev360/design-tokens/assets/ev-2w.jpg'),
  '3W': require('@ev360/design-tokens/assets/ev-3w.jpg'),
  '4W': require('@ev360/design-tokens/assets/ev-4w.jpg'),
};

export function Photo({ type }: { type?: VType }) {
  return <Image source={type ? photos[type] : require('@ev360/design-tokens/assets/hero.jpg')} resizeMode="cover" style={styles.photo} />;
}

export function Label({ children, tone = 'body' }: {
  children: ReactNode;
  tone?: 'body' | 'title' | 'heading' | 'caption' | 'action' | 'error' | 'header';
}) {
  const { language } = useLocale();
  const bold = ['title', 'heading', 'action', 'header'].includes(tone);
  const khmer = language === 'km' || (typeof children === 'string' && /[\u1780-\u17ff]/.test(children));
  const font = !khmer
    ? { fontFamily: bold ? 'Inter_700Bold' : 'Inter_400Regular' }
    : { fontFamily: bold ? 'NotoSansKhmer_700Bold' : 'NotoSansKhmer_400Regular' };
  return (
    <Text accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={[styles.body, styles[tone], font, khmer && styles.khmer, khmer && tone === 'title' && styles.khmerTitle]}>
      {children}
    </Text>
  );
}

export function Card({ children, highlight = false }: { children: ReactNode; highlight?: boolean }) {
  return <View style={[styles.card, highlight && styles.highlight]}>{children}</View>;
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Detail({ label, value }: { label: string; value: string | number }) {
  return <Row><Label tone="caption">{label}</Label><Label>{value}</Label></Row>;
}

export function Button({ children, onPress, secondary, disabled, busy }: {
  children: string; onPress: () => void; secondary?: boolean; disabled?: boolean; busy?: boolean;
}) {
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy }} disabled={off}
      onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.highlight, (pressed || off) && styles.dim]}>
      {busy && <ActivityIndicator color={secondary ? forest : colors.white} />}
      <Label tone={secondary ? 'heading' : 'action'}>{children}</Label>
    </Pressable>
  );
}

export function Choice({ children, selected, onPress }: {
  children: string; selected: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
      style={[styles.choice, selected && styles.selected]}>
      <Label tone={selected ? 'heading' : 'body'}>{children}</Label>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { language } = useLocale();
  return (
    <View style={{ gap: spacing.sm }}>
      <Label>{label}</Label>
      <TextInput accessibilityLabel={label} style={[styles.input, language === 'km' && styles.khmerInput]}
        returnKeyType="done" autoCapitalize="none" autoCorrect={false} {...props} />
    </View>
  );
}

const flags = { en: require('@/assets/flag-gb.png'), km: require('@/assets/flag-kh.png') };

/** A switch with the flag of the language that is on, as on the driver website. */
export function LanguageToggle() {
  const { toggle, language } = useLocale();
  const km = language === 'km';
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: km }} accessibilityLabel="English / ខ្មែរ" style={styles.language} onPress={toggle}>
      <Text style={[styles.code, km && styles.codeOff]}>EN</Text>
      <View style={[styles.track, km && styles.trackOn]}><Image source={flags[language]} style={styles.flag} /></View>
      <Text style={[styles.code, !km && styles.codeOff]}>KH</Text>
    </Pressable>
  );
}

export function Page({ children, title, back, refresh }: {
  children: ReactNode; title: string; back?: boolean; refresh?: () => void;
}) {
  const { t } = useLocale();
  const session = useSession();
  return (
    <SafeAreaView style={styles.page} edges={back || session.screen !== 'tabs' ? undefined : ['top', 'left', 'right']}>
      <View style={styles.bar}>
        {back && <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} style={styles.target}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
          <Label tone="header">←</Label>
        </Pressable>}
        <View style={{ flex: 1 }}><Label tone="header">{title}</Label></View>
        <LanguageToggle />
      </View>
      <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          refreshControl={<RefreshControl refreshing={false} onRefresh={refresh ?? session.refresh} />}>
          {session.error && <Card>
            <Label tone="error">{t(session.error)}</Label>
            <Button secondary onPress={session.refresh}>{t('Refresh')}</Button>
          </Card>}
          {children}
          <Label tone="caption">{t('Team concept. Not an official Grab product.')}</Label>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: forest },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, minHeight: 60, gap: spacing.sm },
  content: { flex: 1, backgroundColor: colors.paper },
  scroll: { width: '100%', maxWidth: 620, alignSelf: 'center', padding: spacing.md, gap: spacing.md, paddingBottom: 40 },
  card: { gap: 12, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  highlight: { backgroundColor: mint, borderColor: mint },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  body: { fontSize: 15, lineHeight: 23, color: colors.ink, flexShrink: 1 },
  title: { fontSize: 25, lineHeight: 34, color: forest },
  heading: { fontSize: 16, lineHeight: 24, color: forest },
  language: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  code: { color: colors.white, fontFamily: 'Inter_700Bold', fontSize: 12 },
  codeOff: { opacity: 0.8, fontFamily: 'Inter_400Regular' },
  track: { width: 56, height: 32, borderRadius: 16, padding: 3, backgroundColor: mint, alignItems: 'flex-start' },
  trackOn: { alignItems: 'flex-end' },
  flag: { width: 26, height: 26, borderRadius: 13 },
  header: { fontSize: 20, lineHeight: 30, color: colors.white, paddingVertical: 6 },
  caption: { fontSize: 14, lineHeight: 22, color: colors.muted },
  action: { fontSize: 16, lineHeight: 24, color: colors.white, textAlign: 'center' },
  error: { color: '#991B1B' },
  khmer: { lineHeight: 35 },
  khmerTitle: { lineHeight: 47 },
  khmerInput: { fontFamily: 'NotoSansKhmer_400Regular', minHeight: 54 },
  target: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  button: { minHeight: 50, padding: 12, backgroundColor: forest, borderRadius: 14, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  choice: { minHeight: 46, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center', borderRadius: 24, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  selected: { backgroundColor: mint, borderColor: forest },
  input: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderColor: colors.muted, borderWidth: 1, color: colors.ink, fontSize: 17, backgroundColor: colors.white },
  dim: { opacity: 0.48 },
  photo: { width: '100%', aspectRatio: 1.9, borderRadius: 13, backgroundColor: mint },
});
