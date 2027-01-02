import { router, type NativeStackHeaderProps } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { IconBack } from './icons';
import { Txt } from './ui';

/**
 * Back arrow and title, on Android. Its built-in header always leaves room for the status bar, also when the app already
 * starts below it (Expo Go), which shows as a gap. These insets are measured from where the app really is.
 */
export function TopBar({ back, options }: NativeStackHeaderProps) {
  const t = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top, backgroundColor: t.bg }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: back ? 6 : 18, paddingRight: 18, gap: 6 }}>
        {back ? (
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" hitSlop={4}
            style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <IconBack color={t.ink} />
          </Pressable>
        ) : null}
        <Txt numberOfLines={1} style={{ flex: 1, fontSize: 20, fontWeight: '600' }}>{options.title ?? ''}</Txt>
      </View>
    </View>
  );
}
