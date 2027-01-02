import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TopBar } from '@/components/TopBar';
import { APP_MAX_WIDTH } from '@/components/ui';
import { migrate } from '@/db/schema';
import { useSideWheel } from '@/lib/sideWheel';
import { AppProvider, useTheme } from '@/lib/store';
import { loadFonts } from '@/theme/fonts';
import { themeOf } from '@/theme/themes';

// A screen opened from a link (a profile link, a password email) gets the tabs under it, so its back arrow leads into the app.
export const unstable_settings = { anchor: '(tabs)' };

// Web: ask the browser not to clear the database when storage runs low (Safari may still, for a tab left unused).
if (Platform.OS === 'web') navigator.storage?.persist?.().catch(() => {});
void loadFonts();

/** Web: the page behind the app, the browser's bar, and (for the next start, before the app is in) the colour to open with. */
function useWebPageColor(bg: string) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.background = bg;
    document.body.style.background = bg;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
    try { localStorage.setItem('glubby-bg', bg); } catch { /* private mode: just this time */ }
  }, [bg]);
}

function Nav() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = APP_MAX_WIDTH !== undefined && width > APP_MAX_WIDTH;
  const column = useRef<ComponentRef<typeof View>>(null);
  useSideWheel(column);
  useWebPageColor(t.bg);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View ref={column} style={[{ flex: 1, width: '100%', maxWidth: APP_MAX_WIDTH, alignSelf: 'center' },
        wide && { borderLeftWidth: 1, borderRightWidth: 1, borderColor: t.line }]}>
        <StatusBar style={t.dark ? 'light' : 'dark'} />
        <Stack screenOptions={{
          headerStyle: { backgroundColor: t.bg }, headerTintColor: t.ink, headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bg }, headerTitleStyle: { fontWeight: '600' },
          ...(Platform.OS === 'ios' ? null : { header: p => <TopBar {...p} /> }),
        }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="workout" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="program/[id]" options={{ title: 'Program' }} />
          <Stack.Screen name="saved/[id]" options={{ title: 'Saved workout' }} />
          <Stack.Screen name="account" options={{ title: 'Account' }} />
          <Stack.Screen name="people" options={{ title: 'People' }} />
          <Stack.Screen name="person/[id]" options={{ title: '' }} />
          <Stack.Screen name="u/[handle]" options={{ title: '' }} />
          <Stack.Screen name="post/[id]" options={{ title: 'Workout' }} />
          <Stack.Screen name="session/[id]" options={{ title: 'Workout' }} />
          <Stack.Screen name="review" options={{ title: 'Reports' }} />
          <Stack.Screen name="auth" options={{ headerShown: false }} />
          <Stack.Screen name="edit-home" options={{ title: 'Edit home', presentation: 'modal' }} />
        </Stack>
      </View>
    </View>
  );
}

/** The database didn't open (in a browser: private browsing, storage full or blocked). Better than a blank screen. */
function DbFailed({ error }: { error: Error }) {
  const t = themeOf(null);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
      <Text style={{ color: t.ink, fontSize: 20, fontWeight: '600', textAlign: 'center' }}>Glubby Fitness couldn’t open your data</Text>
      <Text style={{ color: t.mute, fontSize: 15, textAlign: 'center', maxWidth: 340 }}>
        {Platform.OS === 'web'
          ? 'Private browsing doesn’t work, and the app can be open in only one tab. Close other tabs with it, then try again.'
          : 'Close the app and open it again.'}
      </Text>
      <Text style={{ color: t.dim, fontSize: 12, textAlign: 'center', maxWidth: 340 }}>{error.message}</Text>
      {Platform.OS === 'web' ? (
        <Pressable onPress={() => window.location.reload()} style={{ marginTop: 8, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10, backgroundColor: t.s2 }}>
          <Text style={{ color: t.ink, fontWeight: '600' }}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  const [dbError, setDbError] = useState<Error | null>(null);
  // Called while the provider renders: note it after that render.
  const onDbError = (e: Error) => { setTimeout(() => setDbError(e), 0); };
  if (dbError) return <DbFailed error={dbError} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <SQLiteProvider databaseName="glubby.db" onInit={migrate} onError={onDbError}>
            <AppProvider>
              <Nav />
            </AppProvider>
          </SQLiteProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
