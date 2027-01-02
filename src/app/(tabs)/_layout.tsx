import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDisplay } from '@/components/ui';
import { IconFeed, IconHome, IconProfile, IconProgress, IconTrain } from '@/components/icons';
import { useActivityWatch, useNewActivity } from '@/lib/activity';
import { useTheme } from '@/lib/store';
import { alpha } from '@/theme/themes';

/** Feed · Train · Home · Progress · Profile, with Home in the center and opening first. */
export default function TabsLayout() {
  const t = useTheme();
  const font = useDisplay();
  useActivityWatch();
  const news = useNewActivity();
  // Room for the phone's own navigation bar (gesture pill or 3 buttons), which differs per phone.
  const bottom = Math.max(useSafeAreaInsets().bottom, 6);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.acc,
        tabBarInactiveTintColor: t.dim,
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line, height: 58 + bottom, paddingTop: 6, paddingBottom: bottom },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 15, ...font('500') },
        sceneStyle: { backgroundColor: t.bg },
      }}>
      <Tabs.Screen name="feed" options={{
        title: 'Feed', tabBarAccessibilityLabel: news ? `Feed, ${news} new` : 'Feed',
        tabBarIcon: ({ color }) => (
          <View>
            <IconFeed color={color} />
            {news ? <View style={{ position: 'absolute', top: -2, right: -5, width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: t.bg, backgroundColor: t.acc }} /> : null}
          </View>
        ),
      }} />
      <Tabs.Screen name="train" options={{ title: 'Train', tabBarIcon: ({ color }) => <IconTrain color={color} /> }} />
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <View style={{ width: 44, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
              backgroundColor: focused ? alpha(t.acc, 0.15) : 'transparent' }}>
              <IconHome color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="progress" options={{ title: 'Progress', tabBarIcon: ({ color }) => <IconProgress color={color} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <IconProfile color={color} /> }} />
    </Tabs>
  );
}
