import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TopBar } from '@/components/TopBar';
import { migrate } from '@/db/schema';
import { AppProvider, useTheme } from '@/lib/store';

function Nav() {
  const t = useTheme();
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: t.bg }, headerTintColor: t.ink, headerShadowVisible: false,
        contentStyle: { backgroundColor: t.bg }, headerTitleStyle: { fontWeight: '600' },
        ...(Platform.OS === 'ios' ? null : { header: p => <TopBar {...p} /> }),
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="workout" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="program/[id]" options={{ title: 'Program' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="people" options={{ title: 'People' }} />
        <Stack.Screen name="person/[id]" options={{ title: '' }} />
        <Stack.Screen name="u/[handle]" options={{ title: '' }} />
        <Stack.Screen name="post/[id]" options={{ title: 'Workout' }} />
        <Stack.Screen name="review" options={{ title: 'Reports' }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="edit-home" options={{ title: 'Edit home', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <SQLiteProvider databaseName="glubby.db" onInit={migrate}>
            <AppProvider>
              <Nav />
            </AppProvider>
          </SQLiteProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
